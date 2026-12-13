import unittest
from engine.discovery.descriptive import aggregate,rating

def record(rid,sentiment="negative",topics=("scheduling",),date="2025-02-03",precision="day"):
    return {"record_id":rid,"model_input":"AC cleaning service","complaints":{"aspects":[{}] if topics else [],"topic_ids":list(topics)},"sentiment":{"sentiment":sentiment},"review_date":{"local":date,"precision":precision}}

class DescriptiveTests(unittest.TestCase):
    def test_rating_missing_bounds_and_scales(self):
        self.assertEqual(rating({}), (None,"missing"))
        self.assertEqual(rating({"rating_value":None}), (None,"missing"))
        for value in ("NaN","Infinity","6","0","oops"):
            self.assertEqual(rating({"rating_value":value,"rating_scale_min":"1","rating_scale_max":"5"})[1],"invalid")
        self.assertEqual(rating({"rating_value":"8","rating_scale_min":"1","rating_scale_max":"10"})[1],"incompatible_scale")
    def test_missing_dates_ratings_and_overlap(self):
        records=[record("a",topics=("scheduling","support")),record("b",sentiment="positive",topics=(),date="2025",precision="year"),record("c",date="2025-02",precision="month")]
        data=aggregate(records,{"a":{"rating_value":"1","rating_scale_min":"1","rating_scale_max":"5"},"b":{"rating_value":"5","rating_scale_min":"1","rating_scale_max":"5"}},[{"engine_record_id":"a","source":"one"},{"engine_record_id":"a","source":"one"}])
        self.assertEqual(data["rating"]["average"],3)
        self.assertEqual(data["rating"]["valid_denominator"],2)
        self.assertEqual(data["rating"]["coverage"]["missing"],1)
        self.assertEqual(data["monthly"]["missing_month_records"],1)
        self.assertEqual(data["monthly"]["rows"][0]["records"],2)
        self.assertEqual(data["unique_complaint_records"],2)
        self.assertEqual(sum(r["records"] for r in data["theme"]),3)
        self.assertEqual(sum(r["records"] for r in data["service"]),6)
        self.assertEqual(next(r for r in data["source"] if r["label"]=="one")["records"],1)
    def test_empty_and_duplicate_records(self):
        data=aggregate([],{},[])
        self.assertIsNone(data["rating"]["average"])
        self.assertEqual(data["monthly"]["rows"],[])
        with self.assertRaises(AssertionError):aggregate([record("a"),record("a")],{},[])

if __name__=="__main__":unittest.main()
