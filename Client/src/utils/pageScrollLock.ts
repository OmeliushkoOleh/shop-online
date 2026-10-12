let activeLocks = 0;

export const acquirePageScrollLock = () => {
  activeLocks += 1;
  document.documentElement.classList.add("modal-open");
  document.body.classList.add("modal-open");

  let isReleased = false;
  return () => {
    if (isReleased) return;
    isReleased = true;
    activeLocks = Math.max(0, activeLocks - 1);

    if (activeLocks === 0) {
      document.documentElement.classList.remove("modal-open");
      document.body.classList.remove("modal-open");
    }
  };
};
