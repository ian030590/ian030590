// Legacy article HTML ships an empty menu icon.
document.querySelectorAll('[data-animate-icon="menu"]:empty').forEach((node) => {
  node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line class="animate-icon__menu-line animate-icon__menu-line--top" x1="4" y1="6" x2="20" y2="6"/><line class="animate-icon__menu-line animate-icon__menu-line--middle" x1="4" y1="12" x2="20" y2="12"/><line class="animate-icon__menu-line animate-icon__menu-line--bottom" x1="4" y1="18" x2="20" y2="18"/></svg>';
});
