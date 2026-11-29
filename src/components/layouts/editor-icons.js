/** @jsxImportSource @emotion/react */

/**
 * Line icons for the canvas editor, drawn like the dashboard's own
 * (sidebar-nav.js): 24px grid, 1.5 stroke, round caps — so the editor's
 * toolbar reads as part of the dashboard rather than a row of emoji.
 */
const PATHS = {
  move: ['M18 11V6a2 2 0 0 0-4 0', 'M14 10V4a2 2 0 0 0-4 0v2', 'M10 10.5V6a2 2 0 0 0-4 0v8', 'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'],
  draw: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
  erase: ['m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21', 'M22 21H7', 'm5 11 9 9'],
  note: ['M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z', 'M15 3v6h6'],
  sticker: ['M12 2l2.9 6.26L22 9.27l-5.2 4.73L18.18 21 12 17.27 5.82 21 7.2 14 2 9.27l7.1-1.01L12 2z'],
  tabs: ['M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z', 'M3 10h18'],
  undo: ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  redo: ['m15 14 5-5-5-5', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13'],
  front: ['m12 2 8 4-8 4-8-4 8-4Z', 'm4 12 8 4 8-4', 'm4 17 8 4 8-4'],
  back: ['m4 7 8 4 8-4', 'm12 13 8 4-8 4-8-4 8-4Z'],
  sticky: ['M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9l7-7V5a2 2 0 0 0-2-2h-3', 'M14 21v-5a2 2 0 0 1 2-2h5'],
  hand: ['M4 19c3-1 4-5 6-9s3-5 4-5 1 2 0 5-4 9-2 10 4-3 6-6', 'M3 21h18'],
  text: ['M4 7V5h16v2', 'M9 19h6', 'M12 5v14'],
  left: ['M19 12H5', 'm12 19-7-7 7-7'],
  right: ['M5 12h14', 'm12 5 7 7-7 7'],
  up: ['M12 19V5', 'm5 12 7-7 7 7'],
  down: ['M12 5v14', 'm19 12-7 7-7-7'],
  narrower: ['M4 4v16', 'M20 4v16', 'm9 12 3-3', 'm9 12 3 3', 'M9 12h6'],
  wider: ['M4 4v16', 'M20 4v16', 'm8 12-3 3', 'm8 12-3-3', 'm16 12 3-3', 'm16 12 3 3', 'M5 12h14'],
  smaller: ['M5 12h14'],
  bigger: ['M5 12h14', 'M12 5v14'],
  tilt: ['M21 12a9 9 0 1 1-3-6.7L21 8', 'M21 3v5h-5'],
  trash: ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M10 11v6', 'M14 11v6'],
  plus: ['M12 5v14', 'M5 12h14'],
  check: ['M20 6 9 17l-5-5'],
  room: ['M12 3v18', 'm8 7 4-4 4 4', 'm8 17 4 4 4-4'],
}

export default function EditorIcon({ name, size = 16 }) {
  const paths = PATHS[name] || PATHS.plus
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map(d => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
