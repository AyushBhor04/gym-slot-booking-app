import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="card">
      <h2>Page not found</h2>
      <Link to="/book">Go to Book Slot</Link>
    </div>
  );
}
