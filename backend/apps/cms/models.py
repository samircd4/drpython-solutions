from django.db import models
from django.utils.text import slugify
from apps.utils import generate_custom_id

class TechTag(models.Model):
    name = models.CharField(max_length=100, unique=True)

    def __str__(self):
        return self.name


class PortfolioItem(models.Model):
    CATEGORY_CHOICES = [
        ('web_scraping', 'Industrial Web Scraping'),
        ('ecommerce', 'Premium E-commerce Architecture'),
        ('api_automation', 'High-Velocity API & Automation')
    ]

    # Clean Custom String Primary Key (Maintains Frontend Route Binding)
    id = models.CharField(
        max_length=20, 
        primary_key=True, 
        editable=False,
        help_text="Custom unique identifier (e.g., PF-001)"
    )
    title = models.CharField(max_length=255)
    slug = models.SlugField(
        max_length=255, 
        unique=True, 
        blank=True,
        help_text="Leave blank to automatically generate from the title."
    )
    category = models.CharField(
        max_length=100, 
        choices=CATEGORY_CHOICES, 
        default='web_scraping'
    )
    client_name = models.CharField(max_length=100, default="Confidential Client")
    author = models.ForeignKey(
        "users.CustomUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="portfolio_items"
    )
    description = models.TextField(

        blank=True, 
        help_text="Snippet used on the portfolio grid page."
    )
    challenge = models.TextField(
        blank=True, 
        help_text="What complex engineering obstacle did you face?"
    )
    solution = models.TextField(
        blank=True, 
        help_text="How did you solve it using Python/Django/Playwright?"
    )
    content_markdown = models.TextField(
        blank=True, 
        help_text="Full markdown case-study payload details if needed."
    )
    
    # Keeping both options for asset handling flexibility
    cover_image_url = models.URLField(max_length=500, blank=True)
    gallery = models.JSONField(
        default=list,
        blank=True,
        help_text="Ordered list of extra image URLs shown after the cover.",
    )
    image = models.ImageField(
        upload_to='portfolio/', 
        blank=True, 
        null=True,
        help_text="Upload portfolio screenshot or cover image directly"
    )
    
    technologies = models.JSONField(
        blank=True, 
        null=True, 
        default=list,
        help_text="List of strings: ['Python', 'Playwright']. Optional."
    )
    tags = models.ManyToManyField(
        TechTag, 
        blank=True, 
        related_name="portfolio_items"
    )
    impact_metric = models.CharField(
        max_length=150, 
        blank=True, 
        null=True, 
        help_text="e.g., Extracted 10M+ datapoints daily"
    )
    live_url = models.URLField(blank=True, null=True)
    github_url = models.URLField(blank=True, null=True, help_text="Optional GitHub source code link")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_published = models.BooleanField(default=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Portfolio Item"
        verbose_name_plural = "Portfolio Items"

    def save(self, *args, **kwargs):
        # 1. Automatic Slug Safeguarding
        if not self.slug:
            base_slug = slugify(self.title)
            slug = base_slug
            counter = 1
            while PortfolioItem.objects.filter(slug=slug).exists():
                slug = f"{base_slug}-{counter}"
                counter += 1
            self.slug = slug

        # 2. Sequential String Identifier Assignment (PF-001)
        if not self.id:
            self.id = generate_custom_id(PortfolioItem, "PF-", 3)
            
        super().save(*args, **kwargs)

    def __str__(self):
        return f"[{self.id}] {self.title}"


class BlogPost(models.Model):
    id = models.CharField(
        max_length=20, 
        primary_key=True, 
        editable=False,
        help_text="Custom unique identifier (e.g., BLG-001)"
    )
    title = models.CharField(max_length=255)
    slug = models.SlugField(
        max_length=255, 
        unique=True, 
        blank=True,
        help_text="Leave blank to automatically generate from the title."
    )
    content_markdown = models.TextField(blank=True)
    
    # Direct File Upload Capability Added Here
    featured_image = models.ImageField(
        upload_to='blog/', 
        blank=True, 
        null=True,
        help_text="Upload your featured article banner or image asset directly"
    )
    # Set from the admin editor (an uploaded or pasted URL). featured_image wins when both exist.
    cover_image_url = models.URLField(max_length=500, blank=True)
    gallery = models.JSONField(
        default=list,
        blank=True,
        help_text="Ordered list of extra image URLs shown below the article.",
    )
    
    author = models.ForeignKey(
        "users.CustomUser", 
        on_delete=models.CASCADE, 
        related_name="blog_posts"
    )
    published = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    views_count = models.PositiveIntegerField(default=0)
    likes_count = models.PositiveIntegerField(default=0)
    tags = models.ManyToManyField(
        TechTag, 
        blank=True, 
        related_name="blog_posts"
    )

    def save(self, *args, **kwargs):
        # 1. Automatic Slug Safeguarding
        if not self.slug:
            base_slug = slugify(self.title)
            slug = base_slug
            counter = 1
            while BlogPost.objects.filter(slug=slug).exists():
                slug = f"{base_slug}-{counter}"
                counter += 1
            self.slug = slug

        # 2. Sequential String Identifier Assignment (BLG-001)
        if not self.id:
            self.id = generate_custom_id(BlogPost, "BLG-", 3)
            
        super().save(*args, **kwargs)

    def __str__(self):
        return f"[{self.id}] {self.title}"


class BlogComment(models.Model):
    post = models.ForeignKey(
        BlogPost, 
        on_delete=models.CASCADE, 
        related_name="comments"
    )
    parent = models.ForeignKey(
        'self',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="replies"
    )
    author_name = models.CharField(max_length=100)
    author_email = models.EmailField(blank=True, null=True)
    # Set only from the signed-in request user, never from the payload (R22).
    author = models.ForeignKey(
        "users.CustomUser",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="blog_comments",
    )
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    is_approved = models.BooleanField(default=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Blog Comment"
        verbose_name_plural = "Blog Comments"

    def __str__(self):
        return f"Comment by {self.author_name} on {self.post.title}"