export const mountTradingViewWidget = (container, { type, config, onError }) => {
  const widget = document.createElement('div');
  widget.className = 'tradingview-widget-container__widget';
  const script = document.createElement('script');
  script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${type}.js`;
  script.async = true;
  script.textContent = JSON.stringify(config);

  let hasUnmounted = false;
  let isLoaded = false;
  let retiredHost = null;
  const removeRetiredHost = () => {
    if (!retiredHost) return;
    retiredHost.remove();
    retiredHost = null;
  };

  script.addEventListener('load', () => {
    isLoaded = true;
    if (retiredHost) window.setTimeout(removeRetiredHost, 1000);
  }, { once: true });
  script.addEventListener('error', () => {
    if (!hasUnmounted) onError?.();
    removeRetiredHost();
  }, { once: true });

  container.append(widget, script);

  return () => {
    hasUnmounted = true;
    if (isLoaded) {
      container.replaceChildren();
      return;
    }

    retiredHost = document.createElement('div');
    retiredHost.className = container.className;
    retiredHost.setAttribute('aria-hidden', 'true');
    retiredHost.style.cssText = [
      'position: fixed',
      'left: -10000px',
      'top: 0',
      'width: 1px',
      'height: 1px',
      'overflow: hidden',
      'visibility: hidden',
      'pointer-events: none'
    ].join(';');
    while (container.firstChild) retiredHost.appendChild(container.firstChild);
    document.body.appendChild(retiredHost);
  };
};
