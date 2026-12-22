// Links with a shared offer or a shared ad go straight to the tool.
if (/^#oferta-/.test(location.hash) || /[?&]text=/.test(location.search)) location.replace("app.html" + location.search + location.hash);
