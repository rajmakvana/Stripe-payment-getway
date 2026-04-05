import React from 'react'
import { Link } from 'react-router-dom'
const Cancel : React.FC = () => {
  return (
    <div>
        <br/>
        <h1>Payment failed</h1>
        <br/>
        <p>Your payment was not successful</p>
        <br/>
        <Link to="/">Back to home</Link>
    </div>
  )
}

export default Cancel