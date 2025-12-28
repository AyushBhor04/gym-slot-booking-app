import { Link } from "react-router-dom";

export default function Login() {
  return (
    <div className="card">
      <h2>Login</h2>
      <p>We will connect this to your real login API next.</p>
      <p>
        New user? <Link to="/signup">Sign up</Link>
      </p>
    </div>
  );
}
