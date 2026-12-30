const paths = {
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M9 22h6',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  sound: 'M2 9h5l5-5v16l-5-5H2z M16 8q4 4 0 8 M19 5q7 7 0 14',
  chat: 'M4 4h16q2 0 2 2v10q0 2-2 2h-9l-6 4v-4H4q-2 0-2-2V6q0-2 2-2z M7 9h10 M7 13h6',
  brain: 'M3 12l9-9 9 9-9 9z M9 12h6M12 9v6',
  stop: 'M5 5h14v14H5z',
  wave: 'M2 10v4 M6 6v12 M10 2v20 M14 7v10 M18 4v16 M22 9v6',
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill={name === 'stop' ? 'currentColor' : 'none'}
    >
      <path d={paths[name]} />
    </svg>
  );
}
