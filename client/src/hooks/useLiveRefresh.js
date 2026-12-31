import { useEffect, useState } from 'react';
import { getSocket } from '../services/socket';

// Calls onChange after any of the given socket events, and after the socket
// connects again, because events sent while it was offline are lost.
// Returns false while the connection is down.
// events and onChange should be stable, or it re-subscribes every render.
function useLiveRefresh(events, onChange) {
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleConnect = () => {
      setConnected(true);
      onChange();
    };
    const handleOffline = () => setConnected(false);

    events.forEach((event) => socket.on(event, onChange));
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleOffline);
    socket.on('connect_error', handleOffline);

    return () => {
      events.forEach((event) => socket.off(event, onChange));
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleOffline);
      socket.off('connect_error', handleOffline);
    };
  }, [events, onChange]);

  return connected;
}

export default useLiveRefresh;
