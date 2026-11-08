import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { SITE_LINKS } from './navLinks';
import './NavBar.css';

const NavBar: React.FC = () => {
  return (
    <nav className="nav-bar">
      <div className="nav-left">
        <div className="nav-logo">
          <Link to="/">Oneβóard</Link>
        </div>
        <div className="nav-links">
          {SITE_LINKS.map(({ href, label, isRoute }) => isRoute
            ? <NavLink key={href} to={href} className="nav-link">{label}</NavLink>
            : <a key={href} href={href} className="nav-link">{label}</a>)}
        </div>
      </div>
    </nav>
  );
};

export default NavBar;
