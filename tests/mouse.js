// A real mouse for tests/mac.sh. osascript -l JavaScript tests/mouse.js x y [toX toY]
ObjC.import('CoreGraphics');
function run(args) {
  const [x, y, toX, toY] = args.map(Number);
  const send = (type, x, y) => {
    $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent(null, type, { x, y }, $.kCGMouseButtonLeft));
    delay(0.05);
  };
  send($.kCGEventMouseMoved, x, y);
  delay(0.3);
  send($.kCGEventLeftMouseDown, x, y);
  if (args.length < 4) return send($.kCGEventLeftMouseUp, x, y);
  for (let i = 1; i <= 12; i++)
    send($.kCGEventLeftMouseDragged, x + ((toX - x) * i) / 12, y + ((toY - y) * i) / 12);
  send($.kCGEventLeftMouseUp, toX, toY);
}
