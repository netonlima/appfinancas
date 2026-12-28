/* Aplica o tema salvo antes da página aparecer, para não piscar. */
try{var t=localStorage.getItem("fin-tema");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);}catch(e){}
