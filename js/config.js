// Where player accounts live. Both values are meant to be public: the database only ever gives a player their own save (see cloud/setup.sql).
// While url is empty the site works exactly as before, with everything kept in the browser.
export const CLOUD = { url: '', key: '', ways: [['discord', 'Discord']] };
