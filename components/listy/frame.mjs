// Keep the same cancellation handle when an operation spans several frames.
export function scheduleFrame(callback, frames = 1) {
  const ticket = { id: 0 };
  const advance = () => {
    if (frames-- <= 0) callback();
    else ticket.id = window.requestAnimationFrame(advance);
  };
  advance();
  return ticket;
}
export function cancelFrame(ticket) {
  if (ticket) window.cancelAnimationFrame(ticket.id);
}
