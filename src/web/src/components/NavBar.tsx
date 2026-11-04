import React from 'react';
import { Link } from 'react-router-dom';
import './NavBar.css';

const NavBar: React.FC = () => {
  return (
    <nav className="nav-bar">
      <div className="nav-left">
        <div className="nav-logo">
          <Link to="/">Oneβóard</Link>
        </div>
        <div className="nav-links">
          <Link to="/demo" className="nav-link">Demo</Link>
        </div>
        <div className="nav-links">
          <Link to="/cjkv" className="nav-link">Asian Languages</Link>
        </div>
        <div className="nav-links">
          {/* Static pages (src/web/public/oracle/), built by npm run pages: outside the router */}
          <a href="/oracle/cheatsheet.html" className="nav-link">Cheatsheet</a>
        </div>
      </div>
    </nav>
  );
};

export default NavBar;
