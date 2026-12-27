// Site settings. Change these without touching the code.
window.INTENTLY_CONFIG = {
  // the product's name, shown wherever the page says it
  name: "Intently",
  // where the search service runs, used in the code samples (leave empty for a placeholder)
  apiBase: "",
  // a public search key to show in the samples (leave empty for a placeholder)
  publicKey: "",
  // currency sign for the demo catalogue
  currency: "$",
  // how key requests are sent:
  //   "preview"  sends nothing and says so (the default, safe for testing)
  //   "netlify"  uses Netlify Forms when the site is hosted on Netlify
  //   "endpoint" posts JSON to requestEndpoint below (Formspree, your own API, ...)
  formMode: "endpoint",
  requestEndpoint: "https://formspree.io/f/xqpbwlvk",
  // a line under the form, for example how soon you reply
  contactNote: "",
};
