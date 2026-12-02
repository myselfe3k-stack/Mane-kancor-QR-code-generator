import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/** A large illustration with its title underneath; the whole thing links to the screen. */
function Tile({ to, title, text, image, small }: { to: string; title: string; text: string; image: string; small?: boolean }) {
  return (
    <Link to={to} className="group flex flex-col items-center rounded-2xl p-4 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      {/* Fixed-height frame keeps both titles on the same line when one image is smaller */}
      <div className="flex h-64 items-center justify-center gap-4 sm:h-80 sm:gap-6">
        <ArrowRight
          aria-hidden
          strokeWidth={1.75}
          className="h-12 w-12 shrink-0 text-brand-600 transition-transform duration-300 group-hover:translate-x-2 sm:h-16 sm:w-16"
        />
        <img
          src={image}
          alt=""
          className={`${small ? 'h-52 sm:h-64' : 'h-64 sm:h-80'} w-auto object-contain transition duration-300 group-hover:-translate-y-1 group-hover:scale-105`}
        />
      </div>
      <span className="mt-4 text-xl font-semibold text-slate-900 transition-colors group-hover:text-brand-700">{title}</span>
      <span className="mt-1.5 text-sm text-slate-500 transition-colors group-hover:text-brand-700">{text}</span>
    </Link>
  );
}

export default function HomePage() {
  const { can } = useAuth();
  const none = !can('generate') && !can('scan');

  return (
    <div>
      <div className="mx-auto grid max-w-5xl gap-8 pt-4 sm:grid-cols-2">
        {can('generate') && <Tile to="/generate" title="Generate QR Code" text="Find a product and print its QR label" image="/brand/generate-white.png" small />}
        {can('scan') && <Tile to="/scan" title="Scan QR Code" text="Scan a label to check the product details" image="/brand/scanner-white.png" />}
      </div>
      {none && <div className="card p-8 text-center text-sm text-slate-500">Your role has no features assigned yet. Ask an administrator to grant access.</div>}
    </div>
  );
}
