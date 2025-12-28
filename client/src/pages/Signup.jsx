import { Link } from "react-router-dom";

export default function Signup() {
  return (
    <div className="card">
      <h2>Sign Up</h2>
      <p>We will connect this to your real signup API next.</p>
      <p>
        Already have an account? <Link to="/login">Login</Link>
      </p>
    </div>
  );
}
