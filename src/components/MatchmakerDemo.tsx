import React from 'react';
// Preserve the legacy component name while disabling direct database enumeration and demo seeding.
// Stage 4 will replace this with server-authorised real member discovery.
const MatchmakerDemo: React.FC<{ onNavigate?: (page: any) => void }> = ({ onNavigate }) => (
  <section className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center">
    <h1 className="text-3xl font-serif">Member discovery is not yet available</h1>
    <p className="mt-4 max-w-lg">We are building a secure community for genuine connections. No demonstration profiles are shown as real members.</p>
    <button className="mt-6 underline" onClick={() => onNavigate?.('home')}>Return home</button>
  </section>
);
export default MatchmakerDemo;
