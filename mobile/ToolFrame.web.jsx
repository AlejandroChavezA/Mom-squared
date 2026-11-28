import React, { useEffect, useRef } from 'react';
export default function ToolFrame({ url, frame, onMessage, onError }) {
  const iframe = useRef(null),
    origin = new URL(url).origin;
  useEffect(() => {
    frame.current = { postMessage: (data) => iframe.current?.contentWindow?.postMessage(data, origin) };
    function receive(e) {
      if (e.source === iframe.current?.contentWindow && e.origin === origin) onMessage(e.data);
    }
    window.addEventListener('message', receive);
    return () => {
      frame.current = null;
      window.removeEventListener('message', receive);
    };
  }, [frame, origin, onMessage]);
  return (
    <iframe
      ref={iframe}
      title="Herramientas de Mom²"
      src={url}
      allow="microphone; clipboard-write; web-share"
      onError={onError}
      style={{ border: 0, width: '100%', flex: 1, backgroundColor: '#F8F4EF' }}
    />
  );
}
