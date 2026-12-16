jest.spyOn(console, 'error').mockImplementation(() => undefined);
jest.spyOn(console, 'warn').mockImplementation(() => undefined);


// The Read Plane feed opens its live socket wherever WebSocket exists. Tests
// poll unless they install a fake socket of their own (readPlaneFeed.test.ts).
Object.defineProperty(globalThis, 'WebSocket', { value: undefined, writable: true, configurable: true });
