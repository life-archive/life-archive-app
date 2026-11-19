# Installing OpenLAF on Ubuntu

These instructions cover a basic production installation of the Life Archive App on a current Ubuntu LTS server.

The setup uses:

* Node.js
* systemd
* Apache as a reverse proxy
* Let's Encrypt for HTTPS
* A dedicated `lifearchive` user
* Next.js listening only on `127.0.0.1`

## 1. Install system packages

```bash
sudo apt update
sudo apt upgrade -y

sudo apt install -y git curl apache2 certbot python3-certbot-apache
```

Install the current Node.js LTS release using NodeSource:

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
```

Verify:

```bash
node --version
npm --version
```

## 2. Create the application user

Do not run the application as root.

```bash
sudo adduser --system --group --home /opt/life-archive lifearchive
```

## 3. Clone OpenLAF

```bash
cd /opt

sudo git clone https://github.com/life-archive/life-archive-app.git
sudo chown -R lifearchive:lifearchive /opt/life-archive-app

cd /opt/life-archive-app
```

Install dependencies and build:

```bash
sudo -u lifearchive npm ci
sudo -u lifearchive npm run build
```

Next.js builds can require considerably more memory than the running application. Small VMs may require swap or may be better served by building the application elsewhere.

## 4. Configure the Life Archive content

Place `.life` archives in the location expected by your OpenLAF configuration.

Keep archive content separate from the application itself. This allows the application to be updated without modifying the archives.

For example:

```text
/opt/life-archive-app/       Application
/srv/life-archives/          .life archives
```

The application should only require read access to archive content.

## 5. Create the systemd service

Create:

```bash
sudo nano /etc/systemd/system/life-archive-app.service
```

Add:

```ini
[Unit]
Description=OpenLAF Life Archive App
After=network.target

[Service]
Type=simple
User=lifearchive
Group=lifearchive
WorkingDirectory=/opt/life-archive-app

Environment=NODE_ENV=production

ExecStart=/usr/bin/npm start -- --hostname 127.0.0.1 --port 3000

Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start it:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now life-archive-app
```

Check:

```bash
sudo systemctl status life-archive-app
```

Verify that Next.js is listening only on localhost:

```bash
sudo ss -ltnp | grep :3000
```

You should see:

```text
127.0.0.1:3000
```

and not:

```text
0.0.0.0:3000
```

## 6. Configure Apache

Enable the required modules:

```bash
sudo a2enmod proxy proxy_http headers rewrite ssl
```

Create a site:

```bash
sudo nano /etc/apache2/sites-available/openlaf.conf
```

For HTTP:

```apache
<VirtualHost *:80>
    ServerName example.com
    ServerAlias www.example.com

    RewriteEngine On
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]
</VirtualHost>
```

For HTTPS:

```apache
<IfModule mod_ssl.c>
<VirtualHost *:443>

    ServerName example.com
    ServerAlias www.example.com

    ProxyPreserveHost On

    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/

    RequestHeader set X-Forwarded-Proto "https"

    ErrorLog ${APACHE_LOG_DIR}/openlaf-error.log
    CustomLog ${APACHE_LOG_DIR}/openlaf-access.log combined

</VirtualHost>
</IfModule>
```

Enable the site:

```bash
sudo a2ensite openlaf.conf
sudo apachectl configtest
sudo systemctl reload apache2
```

## 7. Enable HTTPS

Make sure the domain's DNS records point to the server before requesting a certificate.

Then run:

```bash
sudo certbot --apache -d example.com -d www.example.com
```

Verify automatic renewal:

```bash
sudo certbot renew --dry-run
```

## Multiple Domains

One OpenLAF application can serve multiple `.life` archives based on the requested hostname.

For example:

```text
example.com          → main.life
photos.example.com   → photos.life
family.example.com   → family.life
```

All domains can proxy to the same Next.js process:

```apache
ServerName example.com
ServerAlias www.example.com
ServerAlias photos.example.com
ServerAlias family.example.com
```

`ProxyPreserveHost On` preserves the original hostname so OpenLAF can select the appropriate archive.

Each hostname must have a valid DNS record and be covered by the TLS certificate.

## Updating OpenLAF

From the application directory:

```bash
cd /opt/life-archive-app

sudo -u lifearchive git pull --ff-only
sudo -u lifearchive npm ci
sudo -u lifearchive npm run build

sudo systemctl restart life-archive-app
```

Check that the application restarted successfully:

```bash
sudo systemctl status life-archive-app
```

View application logs:

```bash
sudo journalctl -u life-archive-app -f
```

## Small Servers

A small server can run OpenLAF with relatively little memory, but building Next.js requires substantially more memory.

On a 1 GB VM, configure swap before attempting builds:

```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

Make it persistent:

```bash
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Verify:

```bash
free -h
swapon --show
```

For long-term deployments on small servers, consider building OpenLAF in CI and deploying the completed build rather than compiling it on the production server.

## Useful Commands

Restart OpenLAF:

```bash
sudo systemctl restart life-archive-app
```

Application status:

```bash
sudo systemctl status life-archive-app
```

Application logs:

```bash
sudo journalctl -u life-archive-app -f
```

Reload Apache:

```bash
sudo apachectl configtest && sudo systemctl reload apache2
```

Check listening ports:

```bash
sudo ss -tulpn
```

Test the application directly:

```bash
curl -I http://127.0.0.1:3000
```

Test certificate renewal:

```bash
sudo certbot renew --dry-run
```
