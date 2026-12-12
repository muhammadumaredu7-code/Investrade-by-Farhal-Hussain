import { useEffect } from 'react';

const REVEAL_SELECTOR = [
  'main > section',
  'main > article',
  'main > div > section',
  'main > div > article',
  'main section > .grid > *',
  'main article > .grid > *',
  '[data-motion-reveal]'
].join(',');

const GlobalMotion = () => {
  useEffect(() => {
    const revealElements = (root, observer) => {
      if (root instanceof Element && root.matches(REVEAL_SELECTOR)) {
        root.classList.add('motion-reveal');
        if (observer) observer.observe(root);
        else root.classList.add('motion-visible');
      }

      root.querySelectorAll?.(REVEAL_SELECTOR).forEach((element) => {
        element.classList.add('motion-reveal');
        if (observer) observer.observe(element);
        else element.classList.add('motion-visible');
      });
    };

    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('motion-visible');
          observer.unobserve(entry.target);
        });
      }, {
        threshold: 0.08,
        rootMargin: '0px 0px -36px 0px'
      })
      : null;

    revealElements(document.body, observer);

    let frameId = null;
    const pendingNodes = [];
    const mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) pendingNodes.push(node);
        });
      });
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        const nodes = pendingNodes.splice(0);
        nodes.forEach((node) => revealElements(node, observer));
      });
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      mutationObserver.disconnect();
      observer?.disconnect();
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return null;
};

export default GlobalMotion;
