-- Additive migration for existing installations; safe to re-run.
USE library_of_things;

DELIMITER //
DROP PROCEDURE IF EXISTS add_column_if_missing//
CREATE PROCEDURE add_column_if_missing(
    IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_definition VARCHAR(255)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = p_table AND column_name = p_column
    ) THEN
        SET @migration_sql = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
        PREPARE migration_statement FROM @migration_sql;
        EXECUTE migration_statement;
        DEALLOCATE PREPARE migration_statement;
    END IF;
END//
DELIMITER ;

CALL add_column_if_missing('Items', 'item_condition', 'VARCHAR(120) NULL');
CALL add_column_if_missing('Items', 'pickup_details', 'TEXT NULL');
CALL add_column_if_missing('Users', 'is_suspended', 'TINYINT(1) NOT NULL DEFAULT 0');
CALL add_column_if_missing('Deposits', 'refund_amount', 'DECIMAL(10,2) NOT NULL DEFAULT 0');
DROP PROCEDURE add_column_if_missing;

ALTER TABLE Borrow_Requests
    MODIFY COLUMN status ENUM('pending', 'approved', 'rejected', 'cancelled', 'completed') NOT NULL DEFAULT 'pending';
UPDATE Borrow_Requests br
JOIN Loans l ON l.request_id = br.id
SET br.status = 'completed'
WHERE br.status = 'approved' AND l.returned_at IS NOT NULL;

UPDATE Deposits d
JOIN Loans l ON l.id = d.loan_id
SET d.refund_amount = IF(d.status = 'refunded', d.amount, 0)
WHERE l.returned_at IS NOT NULL
  AND d.refund_amount = 0
  AND d.status = 'refunded'
  AND NOT EXISTS (SELECT 1 FROM Late_Fees lf WHERE lf.loan_id = l.id);

CREATE TABLE IF NOT EXISTS Notifications (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT NOT NULL,
    type       VARCHAR(40) NOT NULL,
    message    VARCHAR(1000) NOT NULL,
    link       VARCHAR(255),
    dedupe_key VARCHAR(191) UNIQUE,
    email_sent TINYINT(1) NOT NULL DEFAULT 0,
    read_at    DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE CASCADE,
    INDEX idx_notifications_user_read (user_id, read_at, created_at)
);

CREATE TABLE IF NOT EXISTS Reports (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    reporter_id INT NOT NULL,
    type        ENUM('item', 'user', 'problem') NOT NULL,
    item_id     INT NULL,
    user_id     INT NULL,
    loan_id     INT NULL,
    reason      TEXT NOT NULL,
    status      ENUM('open', 'reviewed', 'resolved', 'dismissed') NOT NULL DEFAULT 'open',
    admin_note  TEXT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    FOREIGN KEY (reporter_id) REFERENCES Users(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES Items(id) ON DELETE SET NULL,
    FOREIGN KEY (user_id) REFERENCES Users(id) ON DELETE SET NULL,
    FOREIGN KEY (loan_id) REFERENCES Loans(id) ON DELETE SET NULL,
    INDEX idx_reports_status_created (status, created_at)
);

-- Keep the existing per-day fee/cap, but refund the unused portion of a deposit.
DELIMITER $$
DROP TRIGGER IF EXISTS trg_after_loan_insert$$
CREATE TRIGGER trg_after_loan_insert
AFTER INSERT ON Loans
FOR EACH ROW
BEGIN
    UPDATE Items i
    JOIN Borrow_Requests br ON br.item_id = i.id
    SET i.status = 'borrowed'
    WHERE br.id = NEW.request_id AND i.status <> 'unlisted';
END$$

DROP TRIGGER IF EXISTS trg_after_loan_return$$
CREATE TRIGGER trg_after_loan_return
AFTER UPDATE ON Loans
FOR EACH ROW
BEGIN
    DECLARE days_late INT;
    DECLARE fee_amount DECIMAL(10,2);
    DECLARE dep_id INT;
    DECLARE dep_amount DECIMAL(10,2);

    IF NEW.returned_at IS NOT NULL AND OLD.returned_at IS NULL THEN
        UPDATE Borrow_Requests SET status = 'completed' WHERE id = NEW.request_id;
        UPDATE Items i
        JOIN Borrow_Requests br ON br.item_id = i.id
        SET i.status = 'available'
        WHERE br.id = NEW.request_id AND i.status <> 'unlisted';

        SET days_late = GREATEST(DATEDIFF(NEW.returned_at, NEW.due_at), 0);
        SELECT id, amount INTO dep_id, dep_amount FROM Deposits WHERE loan_id = NEW.id LIMIT 1;
        IF days_late > 0 THEN
            SET fee_amount = LEAST(days_late * 2.00, dep_amount);
            INSERT INTO Late_Fees (loan_id, days, amount) VALUES (NEW.id, days_late, fee_amount);
            UPDATE Deposits
            SET status = IF(fee_amount >= dep_amount AND fee_amount > 0, 'forfeited', 'refunded'),
                refund_amount = GREATEST(dep_amount - fee_amount, 0)
            WHERE id = dep_id;
            UPDATE Users u
            JOIN Borrow_Requests br ON br.id = NEW.request_id
            SET u.trust_score = GREATEST(u.trust_score - (days_late * 3), 0)
            WHERE u.id = br.borrower_id;
        ELSE
            UPDATE Deposits SET status = 'refunded', refund_amount = dep_amount WHERE id = dep_id;
            UPDATE Users u
            JOIN Borrow_Requests br ON br.id = NEW.request_id
            SET u.trust_score = LEAST(u.trust_score + 2, 200)
            WHERE u.id = br.borrower_id;
        END IF;
    END IF;
END$$
DELIMITER ;
