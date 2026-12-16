export default function WelcomeScreen({ name }) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="welcome">
      <div className="welcome-center">
        <h1 className="welcome-greeting">{greeting}, {name?.trim() || 'there'}</h1>
        <p className="welcome-sub">What can I help with?</p>
      </div>
    </div>
  );
}
