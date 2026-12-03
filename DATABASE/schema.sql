DROP DATABASE IF EXISTS library_of_things;
CREATE DATABASE library_of_things;
USE library_of_things;

SET GLOBAL event_scheduler = ON;

CREATE TABLE Users (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    area          VARCHAR(100) NOT NULL,
    role          ENUM('member', 'admin') NOT NULL DEFAULT 'member',
    trust_score   INT NOT NULL DEFAULT 100,
    is_suspended  TINYINT(1) NOT NULL DEFAULT 0,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE Categories (

    id   INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE Items (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    owner_id     INT NOT NULL,
    category_id  INT NOT NULL,
    name         VARCHAR(150) NOT NULL,
    description  TEXT,
    image_url    VARCHAR(255),
    item_condition VARCHAR(120),
    pickup_details TEXT,
    deposit      DECIMAL(10,2) NOT NULL DEFAULT 0,
    status       ENUM('available', 'requested', 'borrowed', 'unlisted') NOT NULL DEFAULT 'available',
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES Users(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES Categories(id)
);

CREATE TABLE Borrow_Requests (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    item_id      INT NOT NULL,
    borrower_id  INT NOT NULL,
    from_date    DATE NOT NULL,
    to_date      DATE NOT NULL,
    status       ENUM('pending', 'approved', 'rejected', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (item_id) REFERENCES Items(id) ON DELETE CASCADE,
    FOREIGN KEY (borrower_id) REFERENCES Users(id) ON DELETE CASCADE,
    CHECK (to_date >= from_date)
);

CREATE TABLE Loans (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    request_id   INT NOT NULL UNIQUE,
    issued_at    DATETIME NOT NULL,
    due_at       DATETIME NOT NULL,
    returned_at  DATETIME NULL,
    FOREIGN KEY (request_id) REFERENCES Borrow_Requests(id) ON DELETE CASCADE
);

CREATE TABLE Deposits (
    id       INT AUTO_INCREMENT PRIMARY KEY,
    loan_id  INT NOT NULL,
    amount   DECIMAL(10,2) NOT NULL,
    refund_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    status   ENUM('held', 'refunded', 'forfeited') NOT NULL DEFAULT 'held',
    FOREIGN KEY (loan_id) REFERENCES Loans(id) ON DELETE CASCADE
);

CREATE TABLE Late_Fees (
    id       INT AUTO_INCREMENT PRIMARY KEY,
    loan_id  INT NOT NULL,
    days     INT NOT NULL,
    amount   DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (loan_id) REFERENCES Loans(id) ON DELETE CASCADE
);

CREATE TABLE Reviews (
    id        INT AUTO_INCREMENT PRIMARY KEY,
    loan_id   INT NOT NULL UNIQUE,
    rating    INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment   TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (loan_id) REFERENCES Loans(id) ON DELETE CASCADE
);

CREATE TABLE Notifications (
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

CREATE TABLE Reports (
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

CREATE INDEX idx_items_category_status ON Items(category_id, status);
CREATE INDEX idx_items_owner            ON Items(owner_id);
CREATE INDEX idx_requests_item_dates    ON Borrow_Requests(item_id, from_date, to_date);
CREATE INDEX idx_requests_borrower      ON Borrow_Requests(borrower_id);
CREATE INDEX idx_loans_due              ON Loans(due_at, returned_at);

DELIMITER $$

CREATE TRIGGER trg_no_overlap_insert
BEFORE INSERT ON Borrow_Requests
FOR EACH ROW
BEGIN
    DECLARE conflict_count INT;
    SELECT COUNT(*) INTO conflict_count
    FROM Borrow_Requests br
    WHERE br.item_id = NEW.item_id
      AND br.status IN ('pending', 'approved')
      AND NEW.from_date <= br.to_date
      AND NEW.to_date   >= br.from_date;

    IF conflict_count > 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Item already requested/booked for an overlapping date range';
    END IF;
END$$

CREATE TRIGGER trg_after_loan_insert
AFTER INSERT ON Loans
FOR EACH ROW
BEGIN
    UPDATE Items i
    JOIN Borrow_Requests br ON br.id = NEW.request_id
    SET i.status = 'borrowed'
    WHERE i.id = br.item_id AND i.status <> 'unlisted';
END$$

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
        JOIN Borrow_Requests br ON br.id = NEW.request_id
        SET i.status = 'available'
        WHERE i.id = br.item_id AND i.status <> 'unlisted';

        SET days_late = GREATEST(DATEDIFF(NEW.returned_at, NEW.due_at), 0);

        SELECT id, amount INTO dep_id, dep_amount
        FROM Deposits WHERE loan_id = NEW.id LIMIT 1;

        IF days_late > 0 THEN
            SET fee_amount = LEAST(days_late * 2.00, dep_amount);
            INSERT INTO Late_Fees (loan_id, days, amount) VALUES (NEW.id, days_late, fee_amount);
            UPDATE Deposits SET status = IF(fee_amount >= dep_amount AND fee_amount > 0, 'forfeited', 'refunded'),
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

CREATE PROCEDURE issue_loan(IN p_request_id INT, OUT p_loan_id INT)
BEGIN
    DECLARE v_item_id INT;
    DECLARE v_owner_id INT;
    DECLARE v_borrower_id INT;
    DECLARE v_deposit DECIMAL(10,2);
    DECLARE v_to_date DATE;
    DECLARE v_status  VARCHAR(20);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

        SELECT br.item_id, br.status, br.to_date, i.deposit, i.owner_id, br.borrower_id
            INTO v_item_id, v_status, v_to_date, v_deposit, v_owner_id, v_borrower_id
    FROM Borrow_Requests br
    JOIN Items i ON i.id = br.item_id
    WHERE br.id = p_request_id
    FOR UPDATE;

        IF v_owner_id = v_borrower_id THEN
                SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot approve a request to borrow your own item';
        END IF;

    IF v_status <> 'pending' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Request is not pending';
    END IF;

    UPDATE Borrow_Requests SET status = 'approved' WHERE id = p_request_id;

    INSERT INTO Loans (request_id, issued_at, due_at)
    VALUES (p_request_id, NOW(), v_to_date);

    SET p_loan_id = LAST_INSERT_ID();

    INSERT INTO Deposits (loan_id, amount, status) VALUES (p_loan_id, v_deposit, 'held');

    COMMIT;
END$$

CREATE PROCEDURE return_item(IN p_loan_id INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;
    UPDATE Loans SET returned_at = NOW() WHERE id = p_loan_id AND returned_at IS NULL;
    COMMIT;
END$$

DELIMITER ;

CREATE TABLE Overdue_Flags (
    id       INT AUTO_INCREMENT PRIMARY KEY,
    loan_id  INT NOT NULL,
    flagged_on DATE NOT NULL,
    UNIQUE KEY uq_loan_day (loan_id, flagged_on),
    FOREIGN KEY (loan_id) REFERENCES Loans(id) ON DELETE CASCADE
);

CREATE EVENT ev_flag_overdue_loans
ON SCHEDULE EVERY 1 DAY STARTS (CURRENT_DATE + INTERVAL 1 DAY + INTERVAL 1 HOUR)
DO
    INSERT IGNORE INTO Overdue_Flags (loan_id, flagged_on)
    SELECT id, CURRENT_DATE
    FROM Loans
    WHERE returned_at IS NULL AND due_at < NOW();

CREATE VIEW Available_Items AS
SELECT i.id, i.name, i.description, i.image_url, i.deposit, c.name AS category, u.area, u.name AS owner_name
FROM Items i
JOIN Categories c ON c.id = i.category_id
JOIN Users u ON u.id = i.owner_id
WHERE i.status = 'available';

CREATE VIEW Top_Lenders AS
SELECT u.id, u.name, u.area, COUNT(l.id) AS loans_given, u.trust_score
FROM Users u
JOIN Items i ON i.owner_id = u.id
JOIN Borrow_Requests br ON br.item_id = i.id
JOIN Loans l ON l.request_id = br.id
GROUP BY u.id, u.name, u.area, u.trust_score
ORDER BY loans_given DESC;

INSERT INTO Categories (name) VALUES ('Power Tools'), ('Garden'), ('Kitchen'), ('Camping'), ('Electronics');