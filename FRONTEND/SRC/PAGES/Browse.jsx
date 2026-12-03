import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getImageUrl } from '../api';
import { useAuth } from '../App.jsx';

const categoryImages = {
  'Power Tools': 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1000&q=85',
  Garden: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=1000&q=85',
  Kitchen: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=1000&q=85',
  Camping: 'https://images.unsplash.com/photo-1478131143081-80f7f84ca84d?auto=format&fit=crop&w=1000&q=85',
  Electronics: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=1000&q=85'
};

const itemImages = {
  'Cordless Drill Set': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Brushless_Drill.jpg/960px-Brushless_Drill.jpg',
    credit: 'Photo by Hychika · CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Brushless_Drill.jpg'
  },
  'Circular Saw': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/DeWalt_circular_saw_in_use.jpg/960px-DeWalt_circular_saw_in_use.jpg',
    credit: 'Photo by simplicity hunter · CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:DeWalt_circular_saw_in_use.jpg'
  },
  'Pressure Washer': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Pressure_washing.jpg/960px-Pressure_washing.jpg',
    credit: 'Photo by Elekes Andor · CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Pressure_washing.jpg'
  },
  'Electric Hedge Trimmer': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/BnDHedgeTrimmerExtended.JPG/960px-BnDHedgeTrimmerExtended.JPG',
    credit: 'Photo by Simon Speed · Public domain',
    source: 'https://commons.wikimedia.org/wiki/File:BnDHedgeTrimmerExtended.JPG'
  },
  'Stand Mixer': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Kitchen_mixer_attachment_hanging_above_a_metal_bowl_on_a_kitchen_counter.jpg/1280px-Kitchen_mixer_attachment_hanging_above_a_metal_bowl_on_a_kitchen_counter.jpg',
    credit: 'Photo by Shixart1985 · CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:Kitchen_mixer_attachment_hanging_above_a_metal_bowl_on_a_kitchen_counter.jpg'
  },
  'Two-Person Camping Tent': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/5c/Zagedan_Ridge%2C_Camping_tent%2C_Caucasus_Mountains.jpg/960px-Zagedan_Ridge%2C_Camping_tent%2C_Caucasus_Mountains.jpg',
    credit: 'Photo by Vyacheslav Argenberg · CC BY 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Zagedan_Ridge,_Camping_tent,_Caucasus_Mountains.jpg'
  },
  'Portable Projector': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b8/Sony_Portable_Ultra_Short_Throw_Projector_%2826089152123%29.jpg/960px-Sony_Portable_Ultra_Short_Throw_Projector_%2826089152123%29.jpg',
    credit: 'Photo by Maurizio Pesce · CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:Sony_Portable_Ultra_Short_Throw_Projector_(26089152123).jpg'
  },
  'Lawn Mower': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/13/Viking_lawn_mower.jpg/1280px-Viking_lawn_mower.jpg',
    credit: 'Photo by kallerna · CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Viking_lawn_mower.jpg'
  },
  'Garden Hose and Reel': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/ca/Hose_reel_with_hanging_water_nozzle.jpg/1280px-Hose_reel_with_hanging_water_nozzle.jpg',
    credit: 'Photo by PumpkinSky · CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Hose_reel_with_hanging_water_nozzle.jpg'
  },
  'Air Fryer': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Air_Fryer_2020.jpg/1280px-Air_Fryer_2020.jpg',
    credit: 'Photo by I am R. · CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:Air_Fryer_2020.jpg'
  },
  'Food Processor': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1f/Hamilton_Beach_Food_Processor.jpg/1280px-Hamilton_Beach_Food_Processor.jpg',
    credit: 'Photo by Warren Layton · CC BY-SA 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:Hamilton_Beach_Food_Processor.jpg'
  },
  'Bluetooth Speaker': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/JBL_Pulse_5_Portable_Bluetooth_Speaker.jpg/1280px-JBL_Pulse_5_Portable_Bluetooth_Speaker.jpg',
    credit: 'Photo by TaurusEmerald · CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:JBL_Pulse_5_Portable_Bluetooth_Speaker.jpg'
  },
  'Portable Monitor': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b4/External_display_connected_by_usb.jpg/1280px-External_display_connected_by_usb.jpg',
    credit: 'Photo by Masahiko OHKUBO · CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:External_display_connected_by_usb.jpg'
  },
  'Sleeping Bag Pair': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Mummy_bag.jpg/1280px-Mummy_bag.jpg',
    credit: 'Photo by Smack · Public domain',
    source: 'https://commons.wikimedia.org/wiki/File:Mummy_bag.jpg'
  },
  'Portable Camp Stove': {
    src: 'https://upload.wikimedia.org/wikipedia/commons/8/85/BioLite_Camp_Stove_2.jpg',
    credit: 'Photo by BioLite · CC BY-SA 3.0 US',
    source: 'https://commons.wikimedia.org/wiki/File:BioLite_Camp_Stove_2.jpg'
  }
};

const licenseUrls = {
  'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 2.0': 'https://creativecommons.org/licenses/by-sa/2.0/',
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY-SA 3.0 US': 'https://creativecommons.org/licenses/by-sa/3.0/us/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/'
};

export default function Browse() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('');
  const [area, setArea] = useState('');
  const [sort, setSort] = useState('availability');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const latestLoad = useRef(0);

  const load = async (filters = {}) => {
    const loadId = ++latestLoad.current;
    setLoading(true);
    setError('');
    try {
      const params = {};
      const selectedCategory = filters.category ?? category;
      const selectedSearch = filters.search ?? search;
      const selectedArea = filters.area ?? area;
      if (selectedCategory) params.category = selectedCategory;
      if (selectedSearch.trim()) params.search = selectedSearch.trim();
      if (selectedArea.trim()) params.area = selectedArea.trim();
      params.sort = filters.sort ?? sort;
      if (fromDate && toDate) {
        params.from_date = fromDate;
        params.to_date = toDate;
      }
      const results = await api.getItems(params);
      if (loadId === latestLoad.current) setItems(results);
    } catch (err) {
      if (loadId === latestLoad.current) setError(err.message);
    } finally {
      if (loadId === latestLoad.current) setLoading(false);
    }
  };

  useEffect(() => {
    api.getCategories().then(setCategories).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => load({ category, search }), 250);
    return () => window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, search, area, sort, fromDate, toDate]);

  return (
    <div className="browse-page">
      <header className="browse-heading">
        <p className="eyebrow"><span className="eyebrow-mark" /> THE NEIGHBOURHOOD EXCHANGE</p>
        <div className="browse-title-row">
          <div>
            <h1>Good things are<br />better <em>shared.</em></h1>
            <p className="browse-intro">Find useful things nearby, borrow them for a while, and pass the favour on.</p>
          </div>
          <div className="listing-count" aria-live="polite">
            <strong>{String(items.filter((item) => item.date_available).length).padStart(2, '0')}</strong>
            <span>{fromDate && toDate ? <>available for<br />selected dates</> : <>available<br />today</>}</span>
          </div>
        </div>
      </header>

      <form className="filter-bar" onSubmit={(event) => { event.preventDefault(); load(); }}>
        <label className="search-field">
          <span className="field-caption">Find an item</span>
          <input aria-label="Search items" placeholder="Try ‘drill’ or ‘camping’" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label className="category-field">
          <span className="field-caption">Category</span>
          <select aria-label="Filter by category" value={category} onChange={(event) => {
            const selectedCategory = event.target.value;
            setCategory(selectedCategory);
          }}>
            <option value="">All categories</option>
            {categories.map((itemCategory) => <option key={itemCategory.id} value={itemCategory.name}>{itemCategory.name}</option>)}
          </select>
        </label>
        <label className="category-field">
          <span className="field-caption">Pickup area</span>
          <input aria-label="Filter by pickup area" placeholder="Your area" value={area} onChange={(event) => setArea(event.target.value)} />
        </label>
        <label className="category-field">
          <span className="field-caption">Sort by</span>
          <select aria-label="Sort items" value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="availability">Availability</option><option value="popular">Most borrowed</option><option value="rating">Top rated</option>
          </select>
        </label>
        <label><span className="field-caption">From</span><input aria-label="Availability start date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label><span className="field-caption">To</span><input aria-label="Availability end date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
        <button type="submit" disabled={loading}>{loading ? 'Searching…' : 'Find items'}</button>
      </form>

      <section className="inventory-section" aria-labelledby="inventory-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">READY TO BORROW</p>
            <h2 id="inventory-title">Available nearby</h2>
          </div>
          <Link className="text-link" to={user ? '/list-item' : '/register'}>
            {user ? 'Share an item' : 'Join the community'} <span aria-hidden="true">↗</span>
          </Link>
        </div>

        {error && <div className="error-message" role="alert"><span>{error}</span><button type="button" className="retry-button" onClick={load}>Try again</button></div>}

        {loading && items.length === 0 ? (
          <p className="empty-state">Loading the neighbourhood shelf…</p>
        ) : (
          <div className="grid">
            {items.map((item) => {
              const image = itemImages[item.name];
              return (
                <article key={item.id} className="listing-card">
                  <Link to={`/items/${item.id}`} className="listing-link">
                    <div className="listing-image-wrap">
                      <img className="listing-image" src={getImageUrl(item.image_url) || image?.src || categoryImages[item.category]} alt={item.name} loading="lazy" />
                      <span className="category-tag">{item.category}</span>
                      <span className="availability-tag">{item.date_available ? 'Available' : 'Booked for these dates'}</span>
                    </div>
                    <div className="listing-content">
                      <div className="listing-title-row">
                        <h3>{item.name}</h3>
                        <span className="listing-arrow" aria-hidden="true">↗</span>
                      </div>
                      <p className="listing-description">{item.description}</p>
                      <p className="listing-rating">{item.review_count > 0 ? `★ ${Number(item.average_rating).toFixed(1)} · ${item.review_count} review(s)` : `${item.popularity || 0} completed loan(s)`}</p>
                      <div className="listing-meta">
                        <span className="owner-location">{item.area} <span aria-hidden="true">·</span> {item.owner_name}</span>
                        <span className="deposit"><span>Deposit</span> ₹{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(item.deposit))}</span>
                      </div>
                    </div>
                  </Link>
                </article>
              );
            })}
            {items.length === 0 && !error && (
              <div className="empty-state">
                <strong>No items found</strong>
                <span>Try a different search, or clear the category filter.</span>
              </div>
            )}
          </div>
        )}
      </section>
      <details className="image-credits">
        <summary>Image credits</summary>
        <ul>
          {Object.entries(itemImages).map(([itemName, image]) => {
            const [author, license] = image.credit.replace('Photo by ', '').split(' · ');
            return (
              <li key={itemName}>
                <span>{itemName} · {author}</span>
                <a href={image.source} target="_blank" rel="noreferrer">Source</a>
                {licenseUrls[license] ? (
                  <a href={licenseUrls[license]} target="_blank" rel="noreferrer">{license}</a>
                ) : <span>{license}</span>}
              </li>
            );
          })}
        </ul>
      </details>
      <footer className="browse-footer"><span>Borrow well. Return kindly.</span><span>Made for sharing, close to home.</span></footer>
    </div>
  );
}