export const mountTradingViewWidget = (container, { type, config, onError }) => {
  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  const script = document.createElement('script');
  script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${type}.js`;
  script.async = true;
  script.textContent = JSON.stringify(config);

  let hasUnmounted = false;

  script.addEventListener('load', () => {
    // TradingView loaded successfully.
  }, { once: true });
  script.addEventListener('error', () => {
    if (!hasUnmounted) onError?.();
  }, { once: true });

  container.append(widget, script);

  return () => {
    hasUnmounted = true;
    container.replaceChildren();
  };
};
