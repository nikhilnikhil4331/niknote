import React from 'react';
import SiteHome from './SiteHome';

/**
 * /welcome is the legacy marketing URL. It now renders the same
 * homepage as `/` so old links, emails and ads land on one design
 * instead of the retired landing page. Keeping the route (and the
 * default export name) means every existing import and route entry
 * keeps working.
 */
const Welcome = () => <SiteHome />;

export default Welcome;
