import React from 'react';
import { WebView } from 'react-native-webview';
import { Linking } from 'react-native';
export default function ToolFrame({ url, frame, onMessage, onError }) {
  return (
    <WebView
      ref={frame}
      source={{ uri: url }}
      style={{ flex: 1 }}
      onError={onError}
      onHttpError={({ nativeEvent }) => {
        if (nativeEvent.url === url) onError();
      }}
      originWhitelist={['http://*', 'https://*', 'about:blank']}
      javaScriptCanOpenWindowsAutomatically={false}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(req) => {
        if (req.url === 'about:blank' || req.url.split('#')[0] === url.split('#')[0]) return true;
        if (req.isTopFrame !== false && /^(https?:|tel:911$)/.test(req.url))
          Linking.openURL(req.url).catch(() => {});
        return false;
      }}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      allowsInlineMediaPlayback
    />
  );
}
