from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("schedules.urls")),
    path("api/agent/", include("agent.urls")),
]
