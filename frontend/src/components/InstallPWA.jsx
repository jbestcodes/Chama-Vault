import React, { useState, useEffect } from 'react';
import { Smartphone, Download, Share, SquarePlus } from 'lucide-react';
import { Button } from './ui';

const InstallPWA = () => {
    const [installPrompt, setInstallPrompt] = useState(null);
    const [showPrompt, setShowPrompt] = useState(false);
    const [isIOS, setIsIOS] = useState(false);
    const [showIOSInstructions, setShowIOSInstructions] = useState(false);

    useEffect(() => {
        // Check if device is iOS
        const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        setIsIOS(isIOSDevice);

        // Check if already installed
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || 
                            window.navigator.standalone === true;

        // Don't show if already installed
        if (isStandalone) {
            return;
        }

        // Check if user previously dismissed the prompt
        const dismissed = localStorage.getItem('pwa-install-dismissed');
        const dismissedTime = localStorage.getItem('pwa-install-dismissed-time');
        
        // Show again after 7 days if dismissed
        if (dismissed && dismissedTime) {
            const daysSinceDismissed = (Date.now() - parseInt(dismissedTime)) / (1000 * 60 * 60 * 24);
            if (daysSinceDismissed < 7) {
                return;
            }
        }

        // For non-iOS devices, listen for beforeinstallprompt
        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setInstallPrompt(e);
            setShowPrompt(true);
            
            // Track Android prompt shown
            if (window.gtag) {
                window.gtag('event', 'pwa_prompt_shown', {
                    event_category: 'PWA',
                    event_label: 'Android Prompt',
                    platform: 'Android'
                });
            }
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

        // For iOS, show manual instructions after a delay
        if (isIOSDevice && !isStandalone) {
            setTimeout(() => {
                setShowPrompt(true);
                
                // Track iOS prompt shown
                if (window.gtag) {
                    window.gtag('event', 'pwa_prompt_shown', {
                        event_category: 'PWA',
                        event_label: 'iOS Prompt',
                        platform: 'iOS'
                    });
                }
            }, 5000); // Show after 5 seconds
        }

        // Track if user is already using installed PWA
        if (isStandalone && window.gtag) {
            window.gtag('event', 'pwa_launched', {
                event_category: 'PWA',
                event_label: 'App Already Installed',
                value: 1
            });
        }

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        };
    }, []);

    const handleInstallClick = async () => {
        if (!installPrompt) {
            if (isIOS) {
                setShowIOSInstructions(true);
                // Track iOS instruction view
                if (window.gtag) {
                    window.gtag('event', 'pwa_ios_instructions_shown', {
                        event_category: 'PWA',
                        event_label: 'iOS Instructions Viewed'
                    });
                }
            }
            return;
        }

        // Show the install prompt
        installPrompt.prompt();

        // Wait for the user's response
        const { outcome } = await installPrompt.userChoice;
        
        if (outcome === 'accepted') {
            console.log('User accepted the install prompt');
            setShowPrompt(false);
            
            // Track successful PWA install in Google Analytics
            if (window.gtag) {
                window.gtag('event', 'pwa_install_accepted', {
                    event_category: 'PWA',
                    event_label: 'App Installed',
                    value: 1
                });
            }
        } else {
            console.log('User dismissed the install prompt');
            
            // Track PWA install rejection
            if (window.gtag) {
                window.gtag('event', 'pwa_install_dismissed', {
                    event_category: 'PWA',
                    event_label: 'Install Dismissed'
                });
            }
        }

        // Clear the install prompt
        setInstallPrompt(null);
    };

    const handleDismiss = () => {
        setShowPrompt(false);
        setShowIOSInstructions(false);
        localStorage.setItem('pwa-install-dismissed', 'true');
        localStorage.setItem('pwa-install-dismissed-time', Date.now().toString());
        
        // Track prompt dismissal
        if (window.gtag) {
            window.gtag('event', 'pwa_prompt_dismissed', {
                event_category: 'PWA',
                event_label: 'Prompt Closed'
            });
        }
    };

    if (!showPrompt) {
        return null;
    }

    return (
        <>
            {/* Main Install Prompt */}
            <div
                role="dialog"
                aria-labelledby="pwa-install-title"
                style={{
                    position: 'fixed',
                    bottom: '20px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: 'var(--panel)',
                    color: 'var(--ink)',
                    border: '1px solid var(--line)',
                    padding: '16px',
                    borderRadius: 'var(--radius)',
                    boxShadow: '0 8px 24px rgba(23, 35, 30, 0.16)',
                    zIndex: 9999,
                    width: 400,
                    maxWidth: 'calc(100% - 32px)',
                    boxSizing: 'border-box',
                    animation: 'pwaSlideUp 0.25s ease-out'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                    <div style={{
                        width: 40, height: 40, borderRadius: 'var(--radius-sm)', background: 'var(--brand-tint)', color: 'var(--brand)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                    }}>
                        <Smartphone size={20} aria-hidden="true" />
                    </div>
                    <div style={{ flex: 1 }}>
                        <h3 id="pwa-install-title" style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>
                            Install Jaza Nyumba
                        </h3>
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.9rem', color: 'var(--ink-2)' }}>
                            {isIOS
                                ? 'Add it to your home screen to open it like an app.'
                                : 'Install it on your phone to open it like an app.'
                            }
                        </p>
                    </div>
                </div>

                <div className="ui-row" style={{ marginTop: '12px', justifyContent: 'flex-end' }}>
                    <Button variant="ghost" size="sm" onClick={handleDismiss}>
                        Not now
                    </Button>
                    <Button size="sm" icon={isIOS ? null : Download} onClick={handleInstallClick}>
                        {isIOS ? 'Show me how' : 'Install'}
                    </Button>
                </div>
            </div>

            {/* iOS Instructions Modal */}
            {showIOSInstructions && (
                <div
                    onClick={handleDismiss}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(23, 35, 30, 0.6)',
                        zIndex: 10000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '20px'
                    }}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="pwa-ios-title"
                        onClick={(e) => e.stopPropagation()}
                        className="ui-card"
                        style={{
                            maxWidth: '400px',
                            width: '100%',
                            maxHeight: '80vh',
                            overflow: 'auto'
                        }}
                    >
                        <h2 id="pwa-ios-title" style={{ margin: '0 0 12px 0', fontSize: '1.2rem', fontWeight: 700, color: 'var(--ink)' }}>
                            Add Jaza Nyumba to your home screen
                        </h2>

                        <ol style={{
                            margin: '0 0 20px',
                            paddingLeft: '20px',
                            fontSize: '0.95rem',
                            color: 'var(--ink)',
                            lineHeight: 1.8
                        }}>
                            <li>
                                In Safari, tap the <strong>Share</strong> button
                                <Share size={16} aria-hidden="true" style={{ margin: '0 4px', verticalAlign: '-2px', color: 'var(--ink-2)' }} />
                            </li>
                            <li>
                                Scroll down and tap <strong>Add to Home Screen</strong>
                                <SquarePlus size={16} aria-hidden="true" style={{ margin: '0 4px', verticalAlign: '-2px', color: 'var(--ink-2)' }} />
                            </li>
                            <li>
                                Tap <strong>Add</strong> in the top right corner.
                            </li>
                            <li>
                                The Jaza Nyumba icon appears on your home screen.
                            </li>
                        </ol>

                        <Button onClick={handleDismiss} style={{ width: '100%' }}>
                            Got it
                        </Button>
                    </div>
                </div>
            )}

            <style>{`
                @keyframes pwaSlideUp {
                    from {
                        transform: translateX(-50%) translateY(40px);
                        opacity: 0;
                    }
                    to {
                        transform: translateX(-50%) translateY(0);
                        opacity: 1;
                    }
                }
                @media (prefers-reduced-motion: reduce) {
                    [aria-labelledby="pwa-install-title"] { animation: none !important; }
                }
            `}</style>
        </>
    );
};

export default InstallPWA;
