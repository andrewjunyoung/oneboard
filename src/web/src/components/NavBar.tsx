import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useStrings } from '../i18n/LanguageContext';
import LanguageMenu from './LanguageMenu';
import { SITE_LINKS } from './navLinks';
import './NavBar.css';

const LINK_CLASSES = cn(
  'h-8 rounded-full px-3 text-sm font-medium text-white/60 no-underline',
  'hover:bg-transparent hover:text-white',
  'aria-[current=page]:bg-white/10 aria-[current=page]:text-white',
);

const NavBar: React.FC = () => {
  const strings = useStrings().nav;
  return (
    <nav className="nav-bar">
      <div className="nav-left">
        <div className="nav-logo">
          <Link to="/">Oracle</Link>
        </div>
        <div className="flex gap-1">
          {SITE_LINKS.map(({ href, label }) => (
            <Button key={href} asChild variant="ghost" className={LINK_CLASSES}>
              <NavLink to={href}>{strings[label]}</NavLink>
            </Button>
          ))}
        </div>
      </div>
      <LanguageMenu />
    </nav>
  );
};

export default NavBar;
