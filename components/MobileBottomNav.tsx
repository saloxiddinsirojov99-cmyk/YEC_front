'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Heart, Home, LayoutGrid, ShoppingCart, User } from 'lucide-react';
import { getUserFromToken } from '@/services/auth.service';
import { getCartItems } from '@/services/cart.service';

export default function MobileBottomNav() {
  const pathname = usePathname();
  const [cartCount, setCartCount] = useState(0);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    const syncState = () => {
      setIsLoggedIn(Boolean(getUserFromToken()));
      try {
        const items = getCartItems();
        const total = items.reduce((sum, item) => sum + (item.quantity || 1), 0);
        setCartCount(total);
      } catch {
        setCartCount(0);
      }
    };

    syncState();
    window.addEventListener('storage', syncState);
    window.addEventListener('yec-cart-updated', syncState);
    window.addEventListener('focus', syncState);

    return () => {
      window.removeEventListener('storage', syncState);
      window.removeEventListener('yec-cart-updated', syncState);
      window.removeEventListener('focus', syncState);
    };
  }, [pathname]);

  const items = [
    { href: '/', label: 'Bosh sahifa', icon: Home, match: (p: string) => p === '/' },
    {
      href: '/carpets',
      label: 'Katalog',
      icon: LayoutGrid,
      match: (p: string) =>
        p.startsWith('/carpets') ||
        p.startsWith('/turlar') ||
        p.startsWith('/yangi-gilamlar') ||
        p.startsWith('/mashhur-gilamlar') ||
        p.startsWith('/ovalni-gilamlar') ||
        p.startsWith('/joynamozlar') ||
        p.startsWith('/metraj-gilamlar'),
    },
    { href: '/sevimlilar', label: 'Sevimlilar', icon: Heart, match: (p: string) => p.startsWith('/sevimlilar') },
    { href: '/cart', label: 'Savat', icon: ShoppingCart, match: (p: string) => p.startsWith('/cart') || p.startsWith('/checkout'), badge: cartCount },
    {
      href: isLoggedIn ? '/profile' : '/login',
      label: 'Profil',
      icon: User,
      match: (p: string) => p.startsWith('/profile') || p.startsWith('/login') || p.startsWith('/orders') || p.startsWith('/register'),
    },
  ];

  return (
    <nav
      aria-label="Mobil navigatsiya"
      className="md:hidden fixed bottom-0 inset-x-0 z-[70] border-t border-slate-200/90 bg-white/95 backdrop-blur-xl shadow-[0_-6px_24px_rgba(15,23,42,0.07)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname || '/');
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors ${
                active ? 'text-primary' : 'text-slate-500 active:text-primary'
              }`}
            >
              {active ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
              ) : null}
              <span className="relative inline-flex items-center justify-center">
                <Icon size={20} strokeWidth={active ? 2.4 : 2} />
                {typeof item.badge === 'number' && item.badge > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-black leading-none text-white shadow-sm">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                ) : null}
              </span>
              <span className={`text-[10px] leading-tight ${active ? 'font-bold' : 'font-medium'}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
