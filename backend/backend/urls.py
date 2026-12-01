import mimetypes
from pathlib import Path

from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404
from django.urls import include, path, re_path

mimetypes.add_type("application/manifest+json", ".webmanifest")


def serve_frontend(request, asset_path=""):
    dist_dir = Path(settings.FRONTEND_DIST_DIR).resolve()
    if not dist_dir.exists():
        raise Http404("Frontend build not found. Run 'npm run build' in frontend/.")

    target = (dist_dir / asset_path).resolve() if asset_path else dist_dir / "index.html"
    if not str(target).startswith(str(dist_dir)) or not target.is_file():
        target = dist_dir / "index.html"

    content_type, _ = mimetypes.guess_type(str(target))
    return FileResponse(open(target, "rb"), content_type=content_type or "application/octet-stream")


urlpatterns = [
    path('dairy/', include('dairy.urls')),
    path('api/', include('dairy.urls')),
    path('admin/', admin.site.urls),
    re_path(r'^(?P<asset_path>.*)$', serve_frontend),
]
