# Deploy the Youth AI Workbench publisher

English | [中文](README.zh.md)

## Summary

The [publisher](publisher.py) stores static projects in a dedicated SQLite database. Anyone with a project link can open it without signing in. Only a trusted Workbench Host needs the publishing token. Keep this service separate from the workbench UI and other sites that use login cookies.

## Table of Contents

- [Prepare a dedicated service](#prepare)
- [Route the public domain](#route)
- [Connect the Workbench Host](#connect)
- [Verify and roll back](#verify)
- [Dev Note](#dev-note)

<a id="prepare"></a>
## Prepare a dedicated service

The examples assume Linux, Python 3.12 with SQLite, Gunicorn and an existing Nginx installation. Replace the example hostname, paths and port with values for this deployment. Confirm the hostname and loopback port are unused, check free disk and memory, and record the existing sites’ health before changing the proxy.

Use a dedicated, unprivileged service account. Give it read access to `publisher.py` in its own application directory and write access to a private persistent data directory. Install Gunicorn in a dedicated virtual environment. Give only the publisher process these settings through its service manager.

| Variable | Value |
|---|---|
| `WORKBENCH_PUBLISH_ORIGIN` | A dedicated public HTTPS origin, such as `https://works.example.com`, without a path, query or fragment |
| `WORKBENCH_PUBLISH_DB` | An absolute path such as `/var/lib/workbench-publisher/works.sqlite3`. The parent directory must also allow SQLite journal files. |
| `WORKBENCH_PUBLISH_TOKEN` | A separate random publishing token with at least 32 visible ASCII characters and no spaces. Use a secret store and keep the value out of commands, logs and source control. |

Use the application directory as the working directory and the virtual environment’s Gunicorn as the service executable. This example binds only to loopback.

```sh
gunicorn --bind 127.0.0.1:18764 --workers 1 --timeout 45 'publisher:from_env()'
```

The server limits each upload to 300 files, 20 MiB of decoded content and a 32 MiB JSON request. Adjust `WORKBENCH_PUBLISH_MAX_FILES`, `WORKBENCH_PUBLISH_MAX_BYTES` and `WORKBENCH_PUBLISH_MAX_BODY_BYTES` alongside the [Host limits](../../packages/youth/workbench-works/README.md) and proxy settings. Allow for Base64 overhead. Monitor total disk usage separately and use SQLite-aware backups.

<a id="route"></a>
## Route the public domain

Point the new domain at the proxy and obtain its TLS certificate. Add a separate virtual host for this domain only. Keep the existing default site, routes, certificates and application processes unchanged. Match the proxy’s existing listen options and keep request bodies and authorization headers out of logs.

```nginx
server {
    listen 443 ssl;
    server_name works.example.com;
    ssl_certificate /etc/nginx/tls/works.example.com/fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/works.example.com/privkey.pem;
    client_max_body_size 32m;
    location / {
        proxy_pass http://127.0.0.1:18764;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_cache off;
    }
}
```

Keep the upstream private. The proxy must forward `/v1/workspaces/` management requests with their bearer token and allow anonymous `GET` and `HEAD` requests under `/p/`. Run `nginx -t` and resolve errors or conflicting server names before a graceful reload. Verify that existing sites still respond as before.

<a id="connect"></a>
## Connect the Workbench Host

Set `WORKBENCH_PUBLISH_ORIGIN` to the same HTTPS origin in the Host environment. Set `WORKBENCH_PUBLISH_TOKEN_FILE` to the absolute path of a private UTF-8 text file containing only the same token. Keep the file outside the workspace, repository and browser assets. Restrict access to the trusted Host account. Restart the Host after configuration or token rotation. Leave both variables unset to keep publishing disabled.

A token grants management access across the publisher. Workspaces have separate lists, but anyone with the token can make management requests. Use separate publisher instances for independently administered groups. For same-machine tests only, both sides also accept an origin such as `http://127.0.0.1:18764`. A phone cannot reach the server through that address.

<a id="verify"></a>
## Verify and roll back

1. Publish a non-sensitive test project with a relative image path using [My projects](../../packages/youth/workbench-home/README.md). Open the QR code over mobile data and check the image and interactions. Public pages run in a script-enabled browser sandbox. Bundle dependencies locally because external scripts, remote API requests, workers and form submissions are blocked.
2. Publish an edit to the same folder and check the original QR code. Unpublish from **My publications**, reload the URL and check for HTTP `404`. Confirm the local project still opens.
3. If a write times out, refresh the list before retrying. Check the domain and certificate, authorization settings, request size limits and SQLite directory permissions as needed.

To roll back, remove the two Host settings and restart the Host. This alone leaves published URLs accessible. Configure only the publisher’s virtual host to return HTTP `410`, validate the proxy configuration and reload it gracefully. Stop the dedicated publisher and preserve its database for recovery. If retiring the domain, remove its DNS record and let cached records expire before removing the virtual host so requests do not reach the default site. Recheck the existing sites.

<a id="dev-note"></a>
## Dev Note

[Service tests](test_publisher.py) use temporary storage. Public DNS, HTTPS routing and mobile access require verification on the target installation.
