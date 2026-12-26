import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

const Breadcrumbs = ({ customCrumbs = [] }) => {
  const location = useLocation();
  const pathnames = location.pathname.split('/').filter(x => x);

  // Define breadcrumb labels for common routes
  const breadcrumbLabels = {
    '': 'Home',
    'login': 'Log in',
    'register': 'Register',
    'why-us': 'Why Jaza Nyumba',
    'dashboard': 'Dashboard',
    'my-profile': 'My profile',
    'savings-admin': 'Savings',
    'table-banking-admin': 'Merry-go-round',
    'table-banking-member': 'Merry-go-round',
    'loans-and-repayments': 'Loans and repayments',
    'withdrawal-request': 'Withdrawal request',
    'ai-dashboard': 'AI dashboard',
    'performance': 'Performance',
    'terms-and-conditions': 'Terms and conditions',
    'privacy-policy': 'Privacy policy',
    'contact-us': 'Contact us',
    'user-guide': 'User guide',
    'subscribe': 'Subscribe'
  };

  // Combine default and custom breadcrumbs
  const crumbs = [
    { path: '/', label: 'Home' },
    ...pathnames.map((pathname, index) => {
      const path = `/${pathnames.slice(0, index + 1).join('/')}`;
      const customCrumb = customCrumbs.find(crumb => crumb.path === path);
      return {
        path,
        label: customCrumb?.label || breadcrumbLabels[pathname] || pathname.charAt(0).toUpperCase() + pathname.slice(1).replace(/-/g, ' ')
      };
    })
  ];

  // Don't show breadcrumbs on home page
  if (location.pathname === '/') {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" style={{
      width: '100%',
      maxWidth: 1120,
      margin: '0 auto',
      padding: '10px 20px 0',
      boxSizing: 'border-box',
      fontSize: '0.825rem',
      color: 'var(--ink-3)'
    }}>
      <ol style={{
        listStyle: 'none',
        padding: 0,
        margin: 0,
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 2
      }}>
        {crumbs.map((crumb, index) => (
          <li key={crumb.path} style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
            {index > 0 && (
              <ChevronRight size={14} aria-hidden="true" style={{ margin: '0 4px', color: 'var(--ink-3)', flexShrink: 0 }} />
            )}
            {index === crumbs.length - 1 ? (
              <span aria-current="page" style={{ color: 'var(--ink-2)', fontWeight: 500 }}>
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.path}
                style={{ color: 'var(--ink-3)', textDecoration: 'none' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--ink)'; e.currentTarget.style.textDecoration = 'underline'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--ink-3)'; e.currentTarget.style.textDecoration = 'none'; }}
              >
                {crumb.label}
              </Link>
            )}
          </li>
        ))}
      </ol>

      {/* Structured data for breadcrumbs */}
      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": crumbs.map((crumb, index) => ({
            "@type": "ListItem",
            "position": index + 1,
            "name": crumb.label,
            "item": `https://jazanyumba.vercel.app${crumb.path}`
          }))
        })}
      </script>
    </nav>
  );
};

export default Breadcrumbs;
