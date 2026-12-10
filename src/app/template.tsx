/** Re-mounted on every navigation, so each page's panels fade in over the (persistent) globe. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
