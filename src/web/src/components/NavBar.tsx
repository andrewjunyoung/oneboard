import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useStrings } from '../i18n/LanguageContext';
import LanguageToggle from './LanguageToggle';
import { SITE_LINKS } from './navLinks';
import './NavBar.css';

const LINK_CLASSES = cn(
  'text-base text-white no-underline hover:bg-white/10 hover:text-white',
  'aria-[current=page]:bg-white/10',
);

const NavBar: React.FC = () => {
  const strings = useStrings().nav;
  return (
    <nav className="nav-bar">
      <div className="nav-left">
        <div className="nav-logo">
          <Link to="/">Oneβóard</Link>
        </div>
        <div className="flex gap-1">
          {SITE_LINKS.map(({ href, label }) => (
            <Button key={href} asChild variant="ghost" className={LINK_CLASSES}>
              <NavLink to={href}>{strings[label]}</NavLink>
            </Button>
          ))}
        </div>
      </div>
      <LanguageToggle />
    </nav>
  );
};

export default NavBar;
