from django.contrib import admin
from .models import TechTag, PortfolioItem, BlogPost

class PortfolioItemAdmin(admin.ModelAdmin):
    list_display = ["id", "title", "slug", "created_at"]
    search_fields = ["id", "title", "slug", "description"]
    readonly_fields = ["id", "created_at"]
    prepopulated_fields = {"slug": ("title",)}

class BlogPostAdmin(admin.ModelAdmin):
    list_display = ["id", "title", "slug", "author", "published", "published_at", "created_at"]
    list_filter = ["published", "created_at", "published_at"]
    search_fields = ["id", "title", "slug", "content_markdown", "author__username"]
    readonly_fields = ["id", "created_at"]
    prepopulated_fields = {"slug": ("title",)}

admin.site.register(TechTag)
admin.site.register(PortfolioItem, PortfolioItemAdmin)
admin.site.register(BlogPost, BlogPostAdmin)
