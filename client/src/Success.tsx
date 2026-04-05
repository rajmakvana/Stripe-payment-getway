import React from 'react'
import { Link } from 'react-router-dom'
const Success : React.FC = () => {
  return (
    <div style={{ textAlign: 'center', padding: '5rem 2rem', fontFamily: 'sans-serif' }}>
        <div style={{ fontSize: '4rem', marginBottom: '1rem' }}>✅</div>
        <h1 style={{ fontSize: '2.5rem', marginBottom: '1rem', color: '#1a1a1a' }}>Payment Successful!</h1>
        <p style={{ fontSize: '1.2rem', color: '#666', marginBottom: '2.5rem' }}>
          Thank you for your purchase. Your account has been updated.
        </p>
        
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <Link to="/subscriptions" style={{ 
              padding: '1rem 2rem', 
              background: '#635bff', 
              color: 'white', 
              textDecoration: 'none', 
              borderRadius: '8px',
              fontWeight: '600'
          }}>
            Manage My Subscription
          </Link>
          <Link to="/" style={{ 
              padding: '1rem 2rem', 
              background: '#f8f9fa', 
              color: '#1a1a1a', 
              textDecoration: 'none', 
              borderRadius: '8px',
              border: '1px solid #ddd',
              fontWeight: '600'
          }}>
            Back to Home
          </Link>
        </div>
    </div>
  )
}

export default Success