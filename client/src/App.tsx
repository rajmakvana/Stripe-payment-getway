import { useState, useEffect } from 'react'
import './App.css'
import axios from 'axios';
import { Link } from 'react-router-dom';

interface Product {
  _id: string; // Changed from id to _id to match MongoDB
  name: string;
  description: string;
  priceId: string;
  amount: number;
  currency: string;
}

interface CartItem extends Product {
  quantity: number;
}

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await axios.get('http://localhost:3000/stripe/products');
        setProducts(response.data.products);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

  const formatPrice = (amount: number, currency: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(amount / 100);
  };

  const addToCart = (product: Product) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(item => item._id === product._id);
      if (existingItem) {
        return prevCart.map(item =>
          item._id === product._id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prevCart, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prevCart => prevCart.filter(item => item._id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prevCart => prevCart.map(item => {
      if (item._id === productId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const getTotalPrice = () => {
    return cart.reduce((total, item) => total + (item.amount * item.quantity), 0);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    
    setLoading(true);
    try {
      const response = await axios.post('http://localhost:3000/stripe/create-checkout-session', {
        items: cart.map(item => ({
          priceId: item.priceId,
          quantity: item.quantity,
        })),
      });
      window.location.href = response.data.url;
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  if (loading && products.length === 0) return <div className="loading">Loading premium products...</div>;
  if (error) return <div className="error">Error: {error}</div>;

  return (
    <div className="app-container">
      <header className="header">
        <h1>Stripe Premium Store</h1>
        <p>Curated selection of exceptional products</p>
        <div style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <Link to="/subscriptions" className="view-subscriptions-link">
            Explore Premium Plans →
          </Link>
          {localStorage.getItem('userId') && (
            <Link to="/subscriptions" className="view-subscriptions-link" style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1' }}>
              My Subscription Dashboard →
            </Link>
          )}
        </div>
      </header>

      <main className="product-grid">
        {products.map((product) => (
          <div key={product._id} className="product-card">
            <div className="product-info">
              <h3>{product.name}</h3>            
              <p>{product.description || "No description available"}</p>
            </div>
            <div className="product-footer">
              <span className="price">
                {product.amount ? formatPrice(product.amount, product.currency) : "N/A"}
              </span>
              <button className="add-to-cart-btn" onClick={() => addToCart(product)}>Add to Cart</button>
            </div>
          </div>
        ))}
      </main>

      <section className="cart-section">
        <h2>Your Shopping Cart</h2>
        {cart.length === 0 ? (
          <p className="empty-cart-msg">Your cart is empty. Start shopping!</p>
        ) : (
          <>
            <div className="cart-items">
              {cart.map((item) => (
                <div key={item._id} className="cart-item">
                  <div className="item-info">
                    <h4>{item.name}</h4>
                    <p>{formatPrice(item.amount, item.currency)} each</p>
                  </div>
                  <div className="item-controls">
                    <div className="qty-controls">
                      <button className="qty-btn" onClick={() => updateQuantity(item._id, -1)}>-</button>
                      <span className="qty-val">{item.quantity}</span>
                      <button className="qty-btn" onClick={() => updateQuantity(item._id, 1)}>+</button>
                    </div>
                    <button className="remove-btn" onClick={() => removeFromCart(item._id)}>Remove</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="cart-footer">
              <div className="total-container">
                <span className="total-label">Subtotal: </span>
                <span className="total-price">{formatPrice(getTotalPrice(), cart[0].currency)}</span>
              </div>
              <button 
                className="checkout-button" 
                onClick={handleCheckout}
                disabled={loading}
              >
                {loading ? "Redirecting..." : "Proceed to Checkout"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

export default App
