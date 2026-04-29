from django.contrib import admin
from django.urls import include, path
from django.http import JsonResponse


def health(_request):
    return JsonResponse({"status": "ok", "service": "trip-logs-api"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("trips.urls")),
    path("", health),
]
