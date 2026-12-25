/**
 * Runs in the head before the first paint, so the page never flashes in the
 * wrong theme. It also turns motion on, and off again if the page's own script
 * hasn't started after a few seconds, so hidden content can't stay hidden.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,t=null;try{t=localStorage.getItem("theme")}catch(e){}
if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=t;
if(!matchMedia("(prefers-reduced-motion: reduce)").matches){d.dataset.motion="on";setTimeout(function(){if(!window.__effects)delete d.dataset.motion},6000)}})()`;
