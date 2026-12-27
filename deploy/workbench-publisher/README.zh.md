# 部署少年 AI 工作台发布服务

[English](README.md) | 中文

## 概述

[发布服务](publisher.py)将静态作品保存在独立的 SQLite 数据库中。任何拿到作品链接的人都能免登录访问。只有受信任的工作台 Host 需要持有发布令牌。请将发布服务与工作台界面及其他使用登录 Cookie 的站点分开。

## 目录

- [准备独立服务](#prepare)
- [接入公网域名](#route)
- [连接工作台 Host](#connect)
- [验证与回退](#verify)
- [开发备注](#dev-note)

<a id="prepare"></a>
## 准备独立服务

示例环境为 Linux、带 SQLite 的 Python 3.12、Gunicorn 和已有的 Nginx。请按实际部署环境替换示例中的域名、路径和端口。更改代理前，确认域名和回环端口未被占用，检查可用磁盘空间和内存，并记录原有站点的运行情况。

用独立的低权限服务账号运行发布服务。授予该账号读取独立应用目录中 `publisher.py` 的权限，以及写入专用持久化数据目录的权限。在独立的虚拟环境中安装 Gunicorn。通过服务管理器仅向发布进程提供以下设置。

| 变量 | 取值 |
|---|---|
| `WORKBENCH_PUBLISH_ORIGIN` | 独立的公网 HTTPS 地址，例如 `https://works.example.com`，不含路径、查询参数或片段 |
| `WORKBENCH_PUBLISH_DB` | 数据库文件的绝对路径，例如 `/var/lib/workbench-publisher/works.sqlite3`。父目录也必须允许 SQLite 写入日志文件。 |
| `WORKBENCH_PUBLISH_TOKEN` | 单独生成的随机发布令牌，至少 32 个可见 ASCII 字符，不含空格。通过密钥管理服务保管，避免写入命令、日志和代码仓库。 |

将应用目录设为工作目录，使用虚拟环境中的 Gunicorn 启动服务。下例只监听回环地址。

```sh
gunicorn --bind 127.0.0.1:18764 --workers 1 --timeout 45 'publisher:from_env()'
```

服务器默认每次最多接收 300 个文件，解码后合计不超过 20 MiB，JSON 请求体不超过 32 MiB。调整 `WORKBENCH_PUBLISH_MAX_FILES`、`WORKBENCH_PUBLISH_MAX_BYTES` 和 `WORKBENCH_PUBLISH_MAX_BODY_BYTES` 时，请同步核对 [Host 限制](../../packages/youth/workbench-works/README.zh.md)和代理设置，并为 Base64 编码预留空间。另行监控磁盘总用量，采用支持 SQLite 的方式备份数据。

<a id="route"></a>
## 接入公网域名

将新域名解析到代理服务器并申请对应的 TLS 证书。只为该域名新增独立的虚拟主机，保留原有默认站点、路由、证书和应用进程。监听参数应与现有代理配置一致，避免在日志中记录请求体和授权请求头。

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

保持上游端口仅本机可访问。代理需要将 `/v1/workspaces/` 下的管理请求连同 Bearer 令牌一起转发，并允许匿名访问 `/p/` 下的 `GET` 和 `HEAD` 请求。先运行 `nginx -t`，排除配置错误和域名冲突后再平滑重载。确认原有站点仍正常响应。

<a id="connect"></a>
## 连接工作台 Host

在 Host 环境中将 `WORKBENCH_PUBLISH_ORIGIN` 设为同一个 HTTPS 地址。将 `WORKBENCH_PUBLISH_TOKEN_FILE` 设为私有 UTF-8 文本文件的绝对路径，文件只包含与服务器一致的令牌。将文件放在工作区、代码仓库和浏览器资源目录之外，只允许受信任的 Host 账号访问。完成配置或更换令牌后重启 Host。两个变量都不设置时，发布功能保持关闭。

令牌可管理整个发布服务。各工作区的列表相互独立，但持有令牌的人都能发出管理请求。由不同管理员独立管理的群组应使用不同的发布服务实例。仅在同机测试时，两端也可以使用 `http://127.0.0.1:18764` 这样的地址。手机无法通过这个地址访问服务器。

<a id="verify"></a>
## 验证与回退

1. 在[我的作品](../../packages/youth/workbench-home/README.zh.md)中发布一份不含敏感信息、使用相对路径引用图片的测试作品。让手机使用移动数据扫码，检查图片和交互。公开页面在允许运行脚本的浏览器沙箱中打开，外部脚本、远程 API 请求、Worker 和表单提交均会被阻止。请将依赖资源放入作品目录。
2. 修改同一文件夹中的作品并再次发布，用原二维码检查更新。在**我的发布**中撤销发布，重新访问原链接应返回 HTTP `404`。确认本地作品仍能打开。
3. 写入请求超时后，先刷新列表再决定是否重试。按需检查域名和证书、授权设置、请求大小限制和 SQLite 目录权限。

回退时移除 Host 的两个设置并重启 Host。此时已发布的链接仍能访问。仅将发布服务的虚拟主机改为返回 HTTP `410`，校验代理配置后平滑重载。停止独立的发布服务，保留数据库以便恢复。如需停用域名，先移除该域名的 DNS 记录，等缓存过期再移除虚拟主机，避免请求落到默认站点。最后复查原有站点。

<a id="dev-note"></a>
## 开发备注

[服务测试](test_publisher.py)使用临时存储。公网 DNS、HTTPS 路由和手机访问需要在目标环境中验证。
