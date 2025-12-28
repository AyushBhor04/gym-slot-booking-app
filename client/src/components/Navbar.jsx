import { Link, useNavigate } from "react-router-dom";

function getToken() {
  return localStorage.getItem("token");
}

function getUser() {
  const raw = localStorage.getItem("user");
  return raw ? JSON.parse(raw) : null;
}

export default function Navbar() {
  const navigate = useNavigate();
  const token = getToken();
  const user = getUser();

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <header className="navbar">
      <Link className="brand" to="/book">
        Kenzo Fitness
      </Link>

      <nav className="nav-links">
        {token ? (
          <>
            <Link to="/book">Book Slot</Link>
            <Link to="/my-bookings">My Bookings</Link>

            {user?.role === "gymadmin" && <Link to="/admin">Admin</Link>}

            <button className="btn btn-ghost" onClick={logout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Login</Link>
            <Link className="btn btn-primary" to="/signup">
              Sign Up
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
