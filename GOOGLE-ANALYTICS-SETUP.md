# 📊 Google Analytics Setup Guide

## Why You Need Google Analytics
- Track how many people visit your site
- See which keywords bring traffic
- Monitor user behavior
- Measure SEO success

## 🚀 Quick Setup (5 Minutes)

### Step 1: Create Google Analytics Account
1. Go to: https://analytics.google.com/
2. Click "Start measuring"
3. Enter account name: "Money Manager"
4. Click "Next"

### Step 2: Create Property
1. Property name: "Money Manager App"
2. Time zone: Select your timezone
3. Currency: Select your currency
4. Click "Next"

### Step 3: Get Tracking ID
1. Select "Web" platform
2. Enter website URL: `https://moneymanager-jade.vercel.app`
3. Enter stream name: "Money Manager Website"
4. Click "Create stream"
5. Copy your **Measurement ID** (looks like: G-XXXXXXXXXX)

### Step 4: Add to Your Website

Add this code to `frontend/money-manager-frontend/src/index.html` before `</head>`:

```html
<!-- Google Analytics -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXXXX');
</script>
```

**Replace `G-XXXXXXXXXX` with your actual Measurement ID!**

### Step 5: Deploy
```bash
cd frontend/money-manager-frontend
ng build --configuration production
git add .
git commit -m "Add Google Analytics tracking"
git push origin main
```

### Step 6: Verify
1. Visit your website: https://moneymanager-jade.vercel.app
2. Go back to Google Analytics
3. Click "Realtime" in left menu
4. You should see yourself as an active user!

## 📊 What to Track

### Important Metrics
1. **Users** - How many people visit
2. **Sessions** - How many visits total
3. **Bounce Rate** - % who leave immediately
4. **Average Session Duration** - How long people stay
5. **Pages per Session** - How many pages they view

### SEO-Specific Metrics
1. **Organic Search Traffic** - Visitors from Google
2. **Landing Pages** - Which pages people enter from
3. **Keywords** - What people search for (limited data)
4. **Conversion Rate** - % who sign up

## 🎯 Goals to Set Up

### Goal 1: User Registration
1. Go to Admin → Goals
2. Click "New Goal"
3. Name: "User Registration"
4. Type: Destination
5. Destination: `/dashboard` (after successful registration)

### Goal 2: Login
1. Name: "User Login"
2. Type: Destination
3. Destination: `/dashboard`

### Goal 3: Transaction Added
1. Name: "Transaction Added"
2. Type: Event
3. Category: "Transaction"
4. Action: "Add"

## 📈 Reports to Check Weekly

### 1. Acquisition → Overview
- See where traffic comes from
- Focus on "Organic Search"

### 2. Behavior → Site Content → Landing Pages
- See which pages get most traffic
- Optimize top pages for SEO

### 3. Behavior → Site Content → Exit Pages
- See where people leave
- Improve those pages

### 4. Acquisition → Search Console
- Link Google Search Console
- See actual search queries
- Monitor keyword rankings

## 🔗 Link Google Search Console

1. In Google Analytics, go to Admin
2. Click "Property Settings"
3. Scroll to "Search Console"
4. Click "Adjust Search Console"
5. Click "Add"
6. Select your Search Console property
7. Click "Save"

Now you can see search queries in Analytics!

## 📊 Custom Dashboard

Create a custom dashboard to track:
- Daily organic traffic
- Top landing pages
- Conversion rate
- Bounce rate
- Average session duration

## 🎯 Success Benchmarks

### Month 1
- 50-100 organic visitors
- 5-10% conversion rate
- 2-3 minutes average session

### Month 3
- 200-500 organic visitors
- 8-12% conversion rate
- 3-4 minutes average session

### Month 6
- 1000+ organic visitors
- 10-15% conversion rate
- 4-5 minutes average session

## 🚨 Privacy Compliance

### Add Privacy Policy
Create `/privacy-policy` page with:
- What data you collect
- How you use it
- Cookie usage
- User rights

### Cookie Consent (Optional)
Consider adding a cookie consent banner:
```html
<div class="cookie-banner">
  We use cookies to improve your experience.
  <button>Accept</button>
</div>
```

## 📱 Track Events (Advanced)

Add custom event tracking in your Angular components:

```typescript
// In your component
declare let gtag: Function;

// Track button click
trackEvent(action: string, category: string, label: string) {
  gtag('event', action, {
    'event_category': category,
    'event_label': label
  });
}

// Example: Track registration
onRegister() {
  this.trackEvent('sign_up', 'User', 'Registration Form');
  // ... rest of your code
}
```

## 🔍 Debug Mode

Test if Analytics is working:

1. Install Google Analytics Debugger Chrome extension
2. Open your website
3. Open Chrome DevTools (F12)
4. Check Console for GA debug messages

## 📊 Alternative: Google Tag Manager

For more advanced tracking, use Google Tag Manager:
1. Create GTM account: https://tagmanager.google.com/
2. Add GTM container code to your site
3. Add Google Analytics tag through GTM
4. Add custom event triggers

## ✅ Checklist

- [ ] Create Google Analytics account
- [ ] Get Measurement ID
- [ ] Add tracking code to index.html
- [ ] Deploy changes
- [ ] Verify tracking works
- [ ] Set up goals
- [ ] Link Search Console
- [ ] Create custom dashboard
- [ ] Add privacy policy
- [ ] Monitor weekly reports

---

**Remember:** Analytics data takes 24-48 hours to fully populate. Be patient!
