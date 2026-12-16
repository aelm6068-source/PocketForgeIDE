import type { ForwardRefExoticComponent, RefAttributes } from 'react';
import { WebView as NativeWebView, type WebViewProps } from 'react-native-webview';

// react-native-webview 14.0.1 types WebView as WebViewProps & undefined, which collapses JSX props to never.
// Keep the SDK-aligned runtime component while exposing its declared props and instance ref types.
export type CompatibleWebViewInstance = InstanceType<typeof NativeWebView>;

export const CompatibleWebView = NativeWebView as unknown as ForwardRefExoticComponent<
  WebViewProps & RefAttributes<CompatibleWebViewInstance>
>;
