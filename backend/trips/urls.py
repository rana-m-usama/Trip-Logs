from django.urls import path

from .views import plan_trip, geocode_suggest

urlpatterns = [
    path("plan-trip/", plan_trip, name="plan-trip"),
    path("geocode/suggest/", geocode_suggest, name="geocode-suggest"),
]
