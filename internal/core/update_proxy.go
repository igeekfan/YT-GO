package core

import (
	"context"
	"net/http"
	"net/url"
	"strings"
)

type proxyFunc = func(*http.Request) (*url.URL, error)

type defaultTransportProxyKey struct{}

// go-ytdlp downloads yt-dlp with http.DefaultTransport and has no proxy option.
// It does pass on the context, so a request can carry its proxy there.
func init() {
	transport := http.DefaultTransport.(*http.Transport)
	fallback := transport.Proxy
	transport.Proxy = func(req *http.Request) (*url.URL, error) {
		if proxy, ok := req.Context().Value(defaultTransportProxyKey{}).(proxyFunc); ok {
			if proxy == nil {
				return nil, nil
			}
			return proxy(req)
		}
		return fallback(req)
	}
}

func withDefaultTransportProxy(ctx context.Context, proxy proxyFunc) context.Context {
	return context.WithValue(ctx, defaultTransportProxyKey{}, proxy)
}

// updateProxy returns the proxy for downloading components: the update proxy, or
// else the download proxy. It can be "direct".
func (s *Service) updateProxy() string {
	settings := s.GetSettings()
	if proxy := strings.TrimSpace(settings.UpdateProxy); proxy != "" {
		return proxy
	}
	return strings.TrimSpace(settings.Proxy)
}
