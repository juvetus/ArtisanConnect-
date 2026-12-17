'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';

export function Header() {
  const { user, ready, logout } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinkClass = (href: string) => `rounded-md px-3 py-2 transition-colors whitespace-nowrap ${
    pathname === href || (href !== '/' && pathname.startsWith(`${href}/`))
      ? 'bg-amber-50 font-bold text-amber-800 ring-1 ring-amber-200'
      : 'text-stone-700 hover:bg-stone-100'
  }`;

  const { data: unread } = useSWR(user ? 'unread' : null, () => api.unreadCount(), {
    refreshInterval: 20000,
  });

  const { data: notifUnread } = useSWR(user ? 'notif-unread' : null, () => api.notificationsUnread(), {
    refreshInterval: 20000,
  });

  const { data: opportunityUnread } = useSWR(user?.role === 'artisan' ? 'opportunity-notifications-unread' : null, () => api.notificationsOpportunitiesUnread(), {
    refreshInterval: 20000,
  });

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    router.push('/');
  };

  return (
    <header className="border-b border-stone-200 bg-white md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:w-64 md:flex-col md:border-r md:border-b-0">
      <div className="relative mx-auto flex max-w-screen-2xl flex-wrap items-center justify-between gap-4 px-6 py-4 md:h-full md:min-h-0 md:flex-col md:items-stretch md:justify-start md:gap-6 md:px-4 md:py-6">
        <div className="flex items-center gap-4 md:justify-between">
          <Link href="/" aria-label={t('nav_home')} className="block w-[min(52vw,12rem)] shrink-0 md:w-28">
            <Image
              src="/images/logo-artisanconnect-horizontal.png"
              alt="ArtisanConnect"
              width={950}
              height={160}
              priority
              className="h-auto w-full object-contain"
            />
          </Link>

          {/* Sélecteur de langue bilingue (Cameroun : FR / EN) */}
          <div className="flex items-center rounded-full border border-stone-200 bg-stone-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLanguage('fr')}
              className={`rounded-full px-2 py-0.5 transition-colors ${
                language === 'fr'
                  ? 'bg-amber-700 text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="Français"
            >
              🇫🇷 FR
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded-full px-2 py-0.5 transition-colors ${
                language === 'en'
                  ? 'bg-amber-700 text-white shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
              title="English"
            >
              🇬🇧 EN
            </button>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          onClick={() => setMenuOpen((open) => !open)}
          className="rounded-md border border-stone-300 px-3 py-2 text-stone-700 hover:bg-stone-100 md:hidden"
        >
          <span aria-hidden>{menuOpen ? '✕' : '☰'}</span>
        </button>

        <nav
          id="main-navigation"
          onClick={() => setMenuOpen(false)}
          className={`${menuOpen ? 'flex' : 'hidden'} order-3 max-h-[calc(100vh-8rem)] min-w-0 w-full min-h-0 flex-col items-stretch gap-1 overflow-auto border-t border-stone-200 pt-3 text-sm md:order-none md:flex md:max-h-none md:w-full md:flex-1 md:flex-col md:items-stretch md:justify-start md:gap-1 md:overflow-y-auto md:border-t-0 md:border-0 md:pt-0 md:text-sm [&>a]:shrink-0 [&>a]:whitespace-nowrap [&>a]:px-2 [&>a]:py-2.5 [&>button]:shrink-0 [&>button]:whitespace-nowrap [&>button]:px-2 [&>button]:py-2.5`}
        >
          <Link href="/" className={navLinkClass('/')}>
            {t('nav_home')}
          </Link>
          {user?.role !== 'artisan' ? (
            <Link href="/trouver-un-artisan" className={navLinkClass('/trouver-un-artisan')}>
              {user?.role === 'institution' ? (language === 'en' ? 'Source artisans' : 'Sourcer des artisans') : t('nav_find_artisan')}
            </Link>
          ) : null}
          {user?.role !== 'artisan' && user?.role !== 'institution' && user?.role !== 'admin' ? (
            <Link href="/services" className={navLinkClass('/services')}>
              {t('nav_services')}
            </Link>
          ) : null}
          <Link href="/annonces" className={navLinkClass('/annonces')}>
            {t('nav_products')}
          </Link>
          {user?.role !== 'artisan' && user?.role !== 'admin' ? (
            <Link href="/how-it-works" className={navLinkClass('/how-it-works')}>
              {t('nav_how_it_works')}
            </Link>
          ) : null}
          <Link href="/formation" className={navLinkClass('/formation')}>
            {language === 'en' ? 'Video tutorials' : 'Tutoriels vidéo'}
          </Link>
          {user?.role !== 'artisan' && user?.role !== 'admin' ? (
            <Link href="/blog" className={navLinkClass('/blog')}>
              Blog
            </Link>
          ) : null}
          {user?.role !== 'artisan' && user?.role !== 'admin' ? (
            <details className="group rounded-md text-stone-700 open:bg-stone-50">
              <summary onClick={(event) => event.stopPropagation()} className={`cursor-pointer list-none rounded-md px-2 py-2.5 hover:bg-stone-100 [&::-webkit-details-marker]:hidden ${pathname.startsWith('/institutions') ? 'bg-amber-50 font-bold text-amber-800 ring-1 ring-amber-200' : ''}`}>
                {t('nav_organizations')}
                <span aria-hidden className="ml-2 text-xs text-stone-500">▾</span>
              </summary>
              <Link href="/institutions" className={`ml-2 block border-l border-stone-200 pl-3 ${navLinkClass('/institutions')}`}>
                {t('nav_institutions')}
              </Link>
            </details>
          ) : null}
          {!ready ? null : user ? (
            <>
              {user.role === 'admin' && (
                <Link
                  href="/admin"
                  className={navLinkClass('/admin')}
                >
                  {t('nav_admin')}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link href="/admin/formation" className={navLinkClass('/admin/formation')}>
                  {language === 'en' ? 'Manage tutorials' : 'Gérer les tutoriels'}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link
                  href="/admin/services"
                  className={navLinkClass('/admin/services')}
                >
                  {t('nav_validate_services')}
                </Link>
              )}
              {['admin', 'editor', 'viewer'].includes(user.role) && (
                <Link href="/admin/opportunities" className={navLinkClass('/admin/opportunities')}>
                  {language === 'en' ? 'Tender monitoring' : 'Veille appels d’offres'}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link
                  href="/admin/service-orders"
                  className={navLinkClass('/admin/service-orders')}
                >
                  {t('nav_service_requests')}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link href="/admin/customer-requests" className={navLinkClass('/admin/customer-requests')}>
                  {language === 'en' ? 'Request follow-up' : 'Suivi des demandes'}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link href="/admin/group-connectors" className={navLinkClass('/admin/group-connectors')}>
                  {language === 'en' ? 'Group connectors' : 'Connecteurs de groupes'}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link href="/admin/artisan-prospects" className={navLinkClass('/admin/artisan-prospects')}>
                  {language === 'en' ? 'Artisan recruitment' : 'Candidatures artisans'}
                </Link>
              )}
              {user.role === 'admin' && (
                <Link href="/admin/agents" className={navLinkClass('/admin/agents')}>
                  {language === 'en' ? 'Agent autonomy' : 'Autonomie des agents'}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link href="/shop/create" className={navLinkClass('/shop/create')}>
                  {t('nav_create_shop')}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link
                  href="/dashboard"
                  className={navLinkClass('/dashboard')}
                >
                  {t('nav_my_workshop')}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link
                  href="/artisan/services"
                  className={navLinkClass('/artisan/services')}
                >
                  {t('nav_my_services')}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link
                  href="/artisan/service-orders"
                  className={navLinkClass('/artisan/service-orders')}
                >
                  {t('nav_received_requests')}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link href="/artisan/customer-requests" className={`${navLinkClass('/artisan/customer-requests')} flex items-center justify-between gap-2`}>
                  {t('nav_opportunities')}
                  {opportunityUnread && opportunityUnread.unreadCount > 0 ? <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">{opportunityUnread.unreadCount}</span> : null}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link href="/assistant" className={navLinkClass('/assistant')}>
                  {t('nav_assistant')}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link href="/opportunities" className={navLinkClass('/opportunities')}>
                  {language === 'en' ? 'Tenders & groups' : 'Appels d’offres & groupements'}
                </Link>
              )}
              {user.role === 'company' && (
                <Link href="/opportunities" className={navLinkClass('/opportunities')}>
                  {language === 'en' ? 'Tenders' : 'Appels d’offres'}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link href="/assistant/images" className={navLinkClass('/assistant/images')}>
                  {language === 'en' ? 'AI Image Studio' : 'Studio images IA'}
                </Link>
              )}
              {user.role === 'artisan' && (
                <Link href="/formalization" className={navLinkClass('/formalization')}>
                  {t('nav_formalization')}
                </Link>
              )}
              {(user.role === 'artisan' || user.role === 'admin') && (
                <Link href="/resources" className={navLinkClass('/resources')}>
                  {t('nav_resources')}
                </Link>
              )}
              {user.role === 'institution' && (
                <Link href="/institution" className={navLinkClass('/institution')}>
                  {t('nav_institution_space')}
                </Link>
              )}
              <Link href="/profile" className={navLinkClass('/profile')}>
                {t('nav_profile')}
              </Link>
              <Link
                href="/notifications"
                className={`relative ${navLinkClass('/notifications')}`}
                aria-label={t('nav_notifications')}
              >
                🔔
                {notifUnread && notifUnread.unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 py-0.5 text-xs text-white">
                    {notifUnread.unreadCount}
                  </span>
                ) : null}
              </Link>
              {user.role === 'client' && (
                <Link href="/customer-requests" className={navLinkClass('/customer-requests')}>
                  {t('nav_my_requests')}
                </Link>
              )}
              <Link
                href="/orders"
                className={navLinkClass('/orders')}
              >
                {t('nav_my_orders')}
              </Link>
              <Link
                href="/messages"
                className={`relative ${navLinkClass('/messages')}`}
              >
                {t('nav_messages')}
                {unread && unread.unreadCount > 0 ? (
                  <span className="ml-1 rounded-full bg-amber-700 px-1.5 py-0.5 text-xs text-white">
                    {unread.unreadCount}
                  </span>
                ) : null}
              </Link>
              <span className="hidden px-2 text-stone-500 sm:inline">{user?.name}</span>
              <button
                onClick={handleLogout}
                className={navLinkClass('/login')}
              >
                {t('nav_logout')}
              </button>
            </>
          ) : (
            <>
              <Link
                href="/artisans"
                className="rounded-md bg-amber-700 px-3 py-2 font-bold text-white hover:bg-amber-800 md:mt-auto"
              >
                {t('nav_for_artisans')}
              </Link>
              <Link
                href="/login"
                className="rounded-md px-3 py-2 text-stone-700 hover:bg-stone-100"
              >
                {t('nav_login')}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
