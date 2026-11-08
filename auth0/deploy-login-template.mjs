/**
 * Uploads the Universal Login page template: Auth0's default template plus landscape.css, with
 * logo.svg in place of the tenant logo (inlined, so it doesn't need to be hosted anywhere).
 *
 *   AUTH0_TENANT=your-tenant.us.auth0.com AUTH0_MGMT_TOKEN=... node auth0/deploy-login-template.mjs
 *
 * AUTH0_TENANT is the tenant's own domain (Dashboard > Settings), not auth.skriin.com. The token
 * needs read:branding and update:branding (Dashboard > Applications > APIs > Auth0 Management
 * API > API Explorer). Page templates only take effect on a custom domain, which prod has.
 * Any existing template is saved to auth0/template-backup.html before it's replaced.
 *
 * Pass --dry-run to print the template without uploading it, or --json to write the PUT body to
 * auth0/template-body.json for sending by hand (e.g. from Postman).
 */
import { readFile, writeFile } from 'node:fs/promises';

const dir = new URL('.', import.meta.url);
const css = await readFile(new URL('landscape.css', dir), 'utf8');
const logo = (await readFile(new URL('logo.svg', dir))).toString('base64');

const template = `<!DOCTYPE html>
<html lang="{{locale}}">
  <head>
    {%- auth0:head -%}
    <style>
html,
body {
  background: #fff !important;
}
#prompt-logo-center {
  content: url("data:image/svg+xml;base64,${logo}");
  width: 52px !important;
  height: 52px !important;
}
${css}
    </style>
  </head>
  <body class="_widget-auto-layout">
    {%- auth0:widget -%}
  </body>
</html>
`;

if (process.argv.includes('--dry-run')) {
  console.log(template);
  process.exit(0);
}
if (process.argv.includes('--json')) {
  await writeFile(new URL('template-body.json', dir), JSON.stringify({ template }, null, 2));
  console.log('Wrote auth0/template-body.json');
  process.exit(0);
}

const { AUTH0_TENANT, AUTH0_MGMT_TOKEN } = process.env;
if (!AUTH0_TENANT || !AUTH0_MGMT_TOKEN) {
  console.error('Set AUTH0_TENANT and AUTH0_MGMT_TOKEN.');
  process.exit(1);
}

const url = `https://${AUTH0_TENANT}/api/v2/branding/templates/universal-login`;
const headers = { Authorization: `Bearer ${AUTH0_MGMT_TOKEN}`, 'Content-Type': 'application/json' };

const existing = await fetch(url, { headers });
if (existing.ok) {
  const { body } = await existing.json();
  await writeFile(new URL('template-backup.html', dir), body);
  console.log('Saved the current template to auth0/template-backup.html');
} else if (existing.status !== 404) {
  console.error(`Reading the current template failed: ${existing.status} ${await existing.text()}`);
  process.exit(1);
}

const res = await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ template }) });
if (!res.ok) {
  console.error(`Upload failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}
console.log('Universal Login template updated.');
