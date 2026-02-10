from rest_framework.routers import DefaultRouter

from schedules.views import FlightViewSet, ScheduleViewSet

router = DefaultRouter()
router.register("schedules", ScheduleViewSet, basename="schedule")
router.register("flights", FlightViewSet, basename="flight")

urlpatterns = router.urls
