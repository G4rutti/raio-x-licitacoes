export default function Loading() {
  return (
    <div className="wrap" aria-busy="true" style={{ padding: "3rem 0" }}>
      <p className="muted" role="status">
        Consultando o TCE-RJ. Na primeira visita do dia isso leva alguns segundos.
      </p>
      <span className="skel" style={{ width: "60%", height: "2.2rem" }} />
      <span className="skel" style={{ width: "85%" }} />
      <span className="skel" style={{ width: "78%" }} />
      <span className="skel" style={{ width: "82%" }} />
    </div>
  );
}
