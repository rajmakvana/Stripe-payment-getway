import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import './SubscriptionPage.css';

interface Price {
  stripePriceId: string;
  amount: number;
  currency: string;
  interval: 'month' | 'year' | 'week';
}

interface Subscription {
  _id: string;
  stripeProductId: string;
  name: string;
  description: string;
  active: boolean;
  prices: Price[];
}

interface PreviewData {
  payNow: number;
  currency: string;
  credit: number;
  prorationCharge: number;
  nextBillingAmount: number;
  nextBillingDate: string;
  planName: string;
  currentPriceId: string;
}

const SubscriptionPage: React.FC = () => {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPlanPreview, setCurrentPlanPreview] = useState<PreviewData | null>(null);
  const [advanceDays, setAdvanceDays] = useState<number>(1);
  const [advancing, setAdvancing] = useState(false);

  const userId = localStorage.getItem('userId');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchSubscriptionsAndPreview = async () => {
      try {
        const [subRes, previewRes] = await Promise.all([
          axios.get('http://localhost:3000/stripe/subscription'),
          userId ? axios.post('http://localhost:3000/stripe/preview-upgrade', { userId }).catch(() => null) : null
        ]);

        setSubscriptions(subRes.data.subscriptions);
        if (previewRes) {
          setCurrentPlanPreview(previewRes.data);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to fetch data');
      } finally {
        setLoading(false);
      }
    };

    fetchSubscriptionsAndPreview();
  }, [userId]);

  const handleSubscribeOrUpgrade = async (priceId: string) => {
    if (!userId) {
      alert('Please login first to subscribe or upgrade.');
      navigate('/login');
      return;
    }

    setLoading(true);
    try {
      // 1. Try Upgrade directly 
      const response = await axios.post('http://localhost:3000/stripe/upgrade-subscription', {
        userId,
        newPriceId: priceId,
      });

      if (response.data.type === 'no_payment') {
        alert(response.data.message);
        // Refresh the page data to show the new plan immediately
        window.location.reload(); 
      } else if (response.data.url) {
        window.location.href = response.data.url;
      }
    } catch (err: any) {
      // 2. Not found ? -> Create New Subscription (RabbitMQ flow)
      if (err.response?.status === 404 && err.response?.data?.error?.includes('Active subscription not found')) {
        try {
          const newSubRes = await axios.post('http://localhost:3000/stripe/create-subscription', {
            userId,
            priceId,
            customer_email: 'user@example.com' 
          });
          
          const orderId = newSubRes.data.orderId;
          if (orderId) {
             startPolling(orderId);
          }
        } catch (postErr: any) {
          setError(postErr.response?.data?.error || postErr.message || 'Subscription failed');
          setLoading(false);
        }
      } else {
        setError(err.response?.data?.error || err.message || 'Checkout redirection failed');
        setLoading(false);
      }
    }
  };

  const handleAdvanceClock = async () => {
    if (!userId || advanceDays <= 0) return;

    setAdvancing(true);
    try {
      const response = await axios.post('http://localhost:3000/stripe/advance-clock', {
        userId,
        days: advanceDays,
      });

      if (response.data.success) {
        alert(`Successfully advanced clock by ${advanceDays} days!`);
        // Refresh to see updated billing dates
        window.location.reload();
      }
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Failed to advance clock');
    } finally {
      setAdvancing(false);
    }
  };

  const startPolling = (orderId: string) => {
      const interval = setInterval(async () => {
          try {
              const res = await axios.get(`http://localhost:3000/stripe/order/${orderId}`);
              console.log("🔄 Polling status:", res.data.status);
              
              if (res.data.status === "URL_CREATED" && res.data.paymentUrl) {
                  clearInterval(interval);
                  window.location.href = res.data.paymentUrl;
              }
          } catch (err) {
              console.error("❌ Polling error:", err);
              // Maybe stop polling after too many errors?
          }
      }, 2000); // Poll every 2 seconds
  };

  const formatPrice = (amount: number, currency: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(amount / 100);
  };

  if (loading && subscriptions.length === 0) return (
    <div className="subscriptions-container">
      <div className="loading">Elevating your experience...</div>
    </div>
  );

  // Flatten subscriptions to show each price as a separate card
  const flattenedPlans = subscriptions.flatMap(sub =>
    sub.prices.map(price => ({
      ...sub,
      price
    }))
  );

  return (
    <div className="subscriptions-container">
      {/* 🔄 Loading Overlay for Payment Link Generation */}
      {loading && subscriptions.length > 0 && (
         <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            color: 'white',
            backdropFilter: 'blur(5px)'
         }}>
            <div className="spinner" style={{ 
                width: '50px', 
                height: '50px', 
                border: '5px solid #f3f3f3', 
                borderTop: '5px solid #635bff', 
                borderRadius: '50%',
                animation: 'spin 1s linear infinite'
            }}></div>
            <h2 style={{ marginTop: '2rem' }}>Generating Secure Checkout...</h2>
            <p style={{ marginTop: '0.5rem', opacity: 0.8 }}>Please wait a few seconds</p>
            <style>{`
                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }
            `}</style>
         </div>
      )}

      <Link to="/" className="nav-back">
        ← Back to Store
      </Link>

      <header className="subscriptions-header">
        <h1>Premium Subscriptions</h1>
        <p>Choose the perfect plan for your needs. Simple, transparent pricing for everyone.</p>

        <div style={{ marginTop: '2rem', maxWidth: '400px', margin: '2rem auto' }}>
          {!userId ? (
            <button onClick={() => navigate('/login')} style={{ padding: '0.8rem 1.5rem', background: '#e0e0e0', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
              Login to Subscribe / Upgrade
            </button>
          ) : (
            <p style={{ background: '#e6ffe6', padding: '0.8rem', borderRadius: '4px', color: 'green' }}>✓ Logged in ready to upgrade</p>
          )}
        </div>
      </header>

      {error && <div className="error">{error}</div>}

      {/* 🚀 Active Plan Dashboard Section */}
      {currentPlanPreview && (
        <div className="current-plan-dashboard" style={{ 
            background: 'var(--bg-card)', 
            border: '1px solid var(--primary)', 
            borderRadius: '1.5rem', 
            padding: '2rem', 
            marginBottom: '4rem',
            boxShadow: '0 10px 30px -10px rgba(99, 102, 241, 0.2)'
        }}>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            ✨ Your Current Plan Insight
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '2rem' }}>
            <div className="stat-item">
              <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Current Plan</span>
              <span style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-main)' }}>{currentPlanPreview.planName}</span>
            </div>
            <div className="stat-item">
              <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Next Billing Amount</span>
              <span style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-main)' }}>{formatPrice(currentPlanPreview.nextBillingAmount * 100, currentPlanPreview.currency)}</span>
            </div>
            <div className="stat-item">
              <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Next Billing Date</span>
              <span style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-main)' }}>{new Date(currentPlanPreview.nextBillingDate).toLocaleDateString()}</span>
            </div>
            <div className="stat-item">
              <span style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Unused Credits</span>
              <span style={{ fontSize: '1.25rem', fontWeight: '700', color: '#10b981' }}>{formatPrice(currentPlanPreview.credit * 100, currentPlanPreview.currency)}</span>
            </div>
          </div>

          {/* 🛠️ Simulation & Testing Tools */}
          <div className="simulation-tools" style={{ 
              marginTop: '2rem', 
              paddingTop: '2rem', 
              borderTop: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
          }}>
            <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              🧪 Developer Simulation Tools
            </h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Advance the test clock to simulate time passage and verify subscription billing cycles.
            </p>
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>DAYS TO ADVANCE</label>
                    <input 
                        type="number" 
                        min="1" 
                        value={advanceDays} 
                        onChange={(e) => setAdvanceDays(parseInt(e.target.value) || 1)}
                        style={{ 
                            padding: '0.6rem', 
                            borderRadius: '0.5rem', 
                            border: '1px solid var(--border)',
                            background: 'var(--bg-main)',
                            color: 'var(--text-main)',
                            width: '100px'
                        }}
                    />
                </div>
                <button 
                    onClick={handleAdvanceClock}
                    disabled={advancing || loading}
                    className="advance-clock-btn"
                >
                    {advancing ? 'Advancing...' : '⏩ Advance Test Clock'}
                </button>
            </div>
          </div>
        </div>
      )}

      <div className="pricing-grid">
        {flattenedPlans.map((plan, index) => {
          const isActive = currentPlanPreview?.currentPriceId === plan.price.stripePriceId;
          
          return (
            <div 
                key={`${plan._id}-${plan.price.stripePriceId}-${index}`} 
                className={`subscription-card ${isActive ? 'active-plan' : ''}`}
                style={isActive ? { borderColor: '#10b981', background: 'rgba(16, 185, 129, 0.02)' } : {}}
            >
              {isActive && (
                 <div style={{ 
                    position: 'absolute', 
                    top: 0, 
                    right: 0, 
                    background: '#10b981', 
                    color: 'white', 
                    padding: '0.5rem 1rem', 
                    fontSize: '0.75rem', 
                    fontWeight: 800,
                    borderRadius: '0 0 0 1rem'
                 }}>
                   ACTIVE PLAN
                 </div>
              )}
              <div className="card-header">
                <h3>{plan.name} <span className="interval-tag">({plan.price.interval})</span></h3>
                <p>{plan.description || 'Elevate your experience with our premium features and personal support.'}</p>
              </div>

              <div className="price-section">
                <span className="price-value">{formatPrice(plan.price.amount || 0, plan.price.currency)}</span>
                <span className="price-duration">/ {plan.price.interval}</span>
              </div>

              <ul className="features-list">
                <li className="feature-item"><span className="feature-icon">✓</span> Premium Support 24/7</li>
                <li className="feature-item"><span className="feature-icon">✓</span> Exclusive Content Access</li>
                <li className="feature-item"><span className="feature-icon">✓</span> Ad-free Experience</li>
                <li className="feature-item"><span className="feature-icon">✓</span> Priority Processing</li>
              </ul>

              <button
                className="subscribe-btn"
                onClick={() => !isActive && handleSubscribeOrUpgrade(plan.price.stripePriceId)}
                disabled={loading || isActive}
                style={isActive ? { background: '#e0e0e0', color: '#666', cursor: 'default' } : {}}
              >
                {loading ? 'Processing...' : isActive ? 'Current Plan' : `Select ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SubscriptionPage;
