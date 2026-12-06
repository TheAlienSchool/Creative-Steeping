// THE STEEPERVERSE FOOTER
// The same small footer sits under every place a visitor types or signs in: the entrance,
// the portal (the Sage, the vessels, the Hexagong), the sign-in panel and Me in 5D.
// Wherever someone gives us words or an address, the Privacy Policy is one press away.
//
// Each link asks App to open its panel by sending a 'steeperverse-panel' event, so any
// component can carry the footer without passing App's state down to it.
// The panels also open from a web address: /privacy and /press.

const openSteeperversePanel = (name) =>
  window.dispatchEvent(new CustomEvent('steeperverse-panel', { detail: name }));

// pinned: true on the entrance, where the footer rests at the bottom of the screen.
export function SteeperverseFooter({ pinned = false }) {
  return (
    <footer className={`steeperverse-footer${pinned ? ' steeperverse-footer--pinned' : ''}`}>
      <button type="button" onClick={() => openSteeperversePanel('privacy')}>[ PRIVACY POLICY ]</button>
      <button type="button" onClick={() => openSteeperversePanel('press')}>[ PRESS ]</button>
      <button type="button" onClick={() => openSteeperversePanel('about')}>[ ABOUT ]</button>
      <span className="steeperverse-footer-mark">CREÅTIVE STEEPING © {new Date().getFullYear()}</span>
    </footer>
  );
}
